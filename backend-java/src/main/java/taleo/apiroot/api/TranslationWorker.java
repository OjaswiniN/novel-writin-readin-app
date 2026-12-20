package taleo.apiroot.api;

import java.util.UUID;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Configuration
@EnableScheduling
class TranslationScheduling {}

@Service
class TranslationWorker {
    private final JdbcTemplate jdbc;
    private final ObjectProvider<TranslationProvider> providers;
    private final boolean enabled;
    private final TransactionTemplate tx;
    TranslationWorker(JdbcTemplate jdbc,ObjectProvider<TranslationProvider> providers,
        @Value("${taleo.translation.worker-enabled:false}") boolean enabled,
        org.springframework.transaction.PlatformTransactionManager manager) {
        this.jdbc=jdbc;this.providers=providers;this.enabled=enabled;this.tx=new TransactionTemplate(manager);
    }
    record Job(UUID id,UUID lease,String sourceLanguage,String targetLanguage,String title,String body) {}
    boolean available(){return enabled&&providers.getIfAvailable()!=null;}

    @Scheduled(fixedDelayString="${taleo.translation.poll-ms:5000}",initialDelayString="${taleo.translation.initial-delay-ms:5000}")
    public void poll() {
        if(!available())return;
        var provider=providers.getIfAvailable();
        UUID lease=UUID.randomUUID();
        Job job=tx.execute(status->{
            jdbc.update("""
                update chapter_translations t set status='failed',lease_id=null,lease_until=null,updated_at=now()
                where t.origin='ai' and t.status in ('pending','processing') and
                ((t.status='processing' and t.attempts>=3 and t.lease_until<=now())
                 or not exists(select 1 from chapters c join books b on b.id=c.book_id
                   join accounts a on a.id=b.author_id and a.status='active'
                   join book_translation_policy p on p.book_id=b.id and p.allow_ai
                   where c.id=t.chapter_id and c.published_revision=t.source_revision and b.status='published'))
                """);
            var rows=jdbc.query("""
                with candidate as (
                  select t.id from chapter_translations t join chapters c on c.id=t.chapter_id
                  join books b on b.id=c.book_id join accounts a on a.id=b.author_id and a.status='active'
                   join book_translation_policy p on p.book_id=b.id and p.allow_ai
                  where t.origin='ai' and c.published_revision=t.source_revision and b.status='published' and t.attempts<3
                  and ((t.status='pending' and (t.attempts=0 or t.updated_at<now()-interval '30 seconds'))
                       or (t.status='processing' and t.lease_until<=now()))
                  order by t.created_at,t.id limit 1 for update of t skip locked
                ), claimed as (
                  update chapter_translations t set status='processing',attempts=attempts+1,
                    lease_id=?,lease_until=now()+interval '5 minutes',updated_at=now()
                  from candidate where t.id=candidate.id returning t.*
                )
                select t.id,t.lease_id,b.language,t.target_language,r.title,r.body from claimed t
                join chapters c on c.id=t.chapter_id join books b on b.id=c.book_id
                join chapter_revisions r on r.chapter_id=t.chapter_id and r.revision=t.source_revision
                """,(rs,n)->new Job(rs.getObject(1,UUID.class),rs.getObject(2,UUID.class),rs.getString(3),rs.getString(4),
                    rs.getString(5),rs.getString(6)),lease);
            return rows.isEmpty()?null:rows.getFirst();
        });
        if(job==null)return;
        try{
            // No database lock/transaction is held while calling the provider.
            var result=provider.translate(job.sourceLanguage(),job.targetLanguage(),job.title(),job.body());
            if(result==null||result.title()==null||result.title().isBlank()||result.title().length()>200||
                result.body()==null||result.body().isBlank()||result.body().length()>200000)
                throw new IllegalArgumentException("Invalid provider response");
            tx.executeWithoutResult(status->jdbc.update("""
                update chapter_translations t set status='ready',title=?,body=?,lease_id=null,lease_until=null,updated_at=now()
                where t.id=? and t.lease_id=? and t.origin='ai' and t.status='processing' and exists(
                  select 1 from chapters c join books b on b.id=c.book_id
                  join accounts a on a.id=b.author_id and a.status='active'
                   join book_translation_policy p on p.book_id=b.id and p.allow_ai
                  where c.id=t.chapter_id and c.published_revision=t.source_revision and b.status='published')
                """,result.title(),result.body(),job.id(),job.lease()));
        }catch(Exception ex){
            // Never retain provider errors or source content in failure diagnostics.
            tx.executeWithoutResult(status->jdbc.update("""
                update chapter_translations set status=case when attempts>=3 then 'failed' else 'pending' end,
                lease_id=null,lease_until=null,updated_at=now()
                where id=? and lease_id=? and origin='ai' and status='processing'
                """,job.id(),job.lease()));
        }
    }
}
