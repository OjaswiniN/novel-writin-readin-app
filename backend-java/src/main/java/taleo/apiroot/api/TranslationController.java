package taleo.apiroot.api;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1")
class TranslationController {
    private final JdbcTemplate jdbc;
    private final TranslationWorker worker;
    private static final List<String> LANGUAGES=List.of("en","hi","ja","ko","zh","es","fr","de","pt","ar","ru","bn","ta","te","mr","ur","it","tr");
    TranslationController(JdbcTemplate jdbc,TranslationWorker worker){this.jdbc=jdbc;this.worker=worker;}
    record Policy(@NotNull Boolean allowAi) {}
    record LanguageCatalog(List<String> targetLanguages,boolean aiAvailable) {}
    record Manual(@NotNull @Min(1) Integer sourceRevision,@NotBlank @Size(max=200) String title,
        @NotBlank @Size(max=200000) String body) {}
    record Translation(UUID id,int sourceRevision,String targetLanguage,String origin,String status,String title,String body,OffsetDateTime updatedAt) {}
    record TranslationSummary(String targetLanguage,String origin,String status,int sourceRevision) {}
    record Source(int revision,String language,boolean allowAi) {}
    record ReaderOptions(int sourceRevision,String sourceLanguage,boolean allowAi,boolean aiAvailable,List<String> targetLanguages,List<TranslationSummary> translations) {}

    @GetMapping("/reader/translation-languages")
    LanguageCatalog languages(){return new LanguageCatalog(LANGUAGES,worker.available());}

    @GetMapping("/writer/books/{book}/translation-policy")
    Policy policy(@AuthenticationPrincipal UUID account,@PathVariable UUID book){
        ownBook(account,book,false);return new Policy(allowed(book));
    }

    @PutMapping("/writer/books/{book}/translation-policy")
    @Transactional
    Policy updatePolicy(@AuthenticationPrincipal UUID account,@PathVariable UUID book,@Valid @RequestBody Policy input){
        ownBook(account,book,true);
        jdbc.update("""
            insert into book_translation_policy(book_id,allow_ai) values (?,?)
            on conflict(book_id) do update set allow_ai=excluded.allow_ai,updated_at=now()
            """,book,input.allowAi());
        if(!input.allowAi())jdbc.update("""
            update chapter_translations t set status='failed',lease_id=null,lease_until=null,updated_at=now()
            where t.origin='ai' and t.status in ('pending','processing')
            and exists(select 1 from chapters c where c.id=t.chapter_id and c.book_id=?)
            """,book);
        return input;
    }

    @PutMapping("/writer/books/{book}/chapters/{chapter}/translations/{language}")
    @Transactional
    Translation saveManual(@AuthenticationPrincipal UUID account,@PathVariable UUID book,@PathVariable UUID chapter,
        @PathVariable String language,@Valid @RequestBody Manual input) {
        String sourceLanguage=ownBook(account,book,true),target=language(language,sourceLanguage);
        one(jdbc.query("""
            select r.revision from chapter_revisions r join chapters c on c.id=r.chapter_id
            where c.book_id=? and c.id=? and r.revision=?
            """,(rs,n)->rs.getInt(1),book,chapter,input.sourceRevision()));
        jdbc.update("""
            insert into chapter_translations(id,chapter_id,source_revision,target_language,origin,status,title,body)
            values (?,?,?,?,'author','ready',?,?)
            on conflict(chapter_id,source_revision,target_language) do update set origin='author',status='ready',
              title=excluded.title,body=excluded.body,attempts=0,lease_id=null,lease_until=null,updated_at=now()
            """,UUID.randomUUID(),chapter,input.sourceRevision(),target,input.title().strip(),input.body());
        return find(chapter,input.sourceRevision(),target);
    }

    @GetMapping("/writer/books/{book}/chapters/{chapter}/translations")
    List<TranslationSummary> writerList(@AuthenticationPrincipal UUID account,@PathVariable UUID book,@PathVariable UUID chapter,
        @RequestParam @Min(1) int revision) {
        ownBook(account,book,false);ownChapter(book,chapter);
        return jdbc.query("select target_language,origin,status,source_revision from chapter_translations where chapter_id=? and source_revision=? order by target_language",
            TranslationController::mapSummary,chapter,revision);
    }

    @GetMapping("/writer/books/{book}/chapters/{chapter}/translations/{language}")
    Translation writerGet(@AuthenticationPrincipal UUID account,@PathVariable UUID book,@PathVariable UUID chapter,
        @PathVariable String language,@RequestParam @Min(1) int revision) {
        String source=ownBook(account,book,false);ownChapter(book,chapter);
        return find(chapter,revision,language(language,source));
    }

    @DeleteMapping("/writer/books/{book}/chapters/{chapter}/translations/{language}")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@AuthenticationPrincipal UUID account,@PathVariable UUID book,@PathVariable UUID chapter,@PathVariable String language,
        @RequestParam @Min(1) int revision) {
        ownBook(account,book,true);ownChapter(book,chapter);
        jdbc.update("delete from chapter_translations where chapter_id=? and source_revision=? and target_language=?",
            chapter,revision,language.toLowerCase(Locale.ROOT));
    }

    @GetMapping("/reader/books/{book}/chapters/{chapter}/translation-options")
    @Transactional
    ReaderOptions options(@PathVariable UUID book,@PathVariable UUID chapter) {
        Source source=published(book,chapter);
        String base=source.language().toLowerCase(Locale.ROOT).split("-",2)[0];
        return new ReaderOptions(source.revision(),source.language(),source.allowAi(),worker.available(),
            LANGUAGES.stream().filter(t->!t.equals(base)).toList(),readerSummaries(chapter,source));
    }

    @GetMapping("/reader/books/{book}/chapters/{chapter}/translations")
    @Transactional
    List<TranslationSummary> readerList(@PathVariable UUID book,@PathVariable UUID chapter){
        return readerSummaries(chapter,published(book,chapter));
    }
    private List<TranslationSummary> readerSummaries(UUID chapter,Source source){
        return jdbc.query("""
            select target_language,origin,status,source_revision from chapter_translations
            where chapter_id=? and source_revision=? and (origin='author' or ?) order by target_language
            """,TranslationController::mapSummary,chapter,source.revision(),source.allowAi());
    }

    @GetMapping("/reader/books/{book}/chapters/{chapter}/translations/{language}")
    @Transactional
    Translation readerGet(@PathVariable UUID book,@PathVariable UUID chapter,@PathVariable String language){
        Source source=published(book,chapter);
        Translation t=find(chapter,source.revision(),language(language,source.language()));
        if(t.origin().equals("ai")&&!source.allowAi())throw error(HttpStatus.NOT_FOUND,"Translation not available");
        return t;
    }

    @PostMapping("/reader/books/{book}/chapters/{chapter}/translations/{language}")
    @Transactional
    Translation request(@PathVariable UUID book,@PathVariable UUID chapter,@PathVariable String language) {
        Source source=published(book,chapter,true);
        String target=language(language,source.language());
        var current=jdbc.query("select * from chapter_translations where chapter_id=? and source_revision=? and target_language=?",
            TranslationController::mapTranslation,chapter,source.revision(),target);
        if(!current.isEmpty()&&current.getFirst().origin().equals("author"))return current.getFirst();
        if(!source.allowAi())throw error(HttpStatus.FORBIDDEN,"Author has not enabled AI translation");
        if(!current.isEmpty())return current.getFirst();
        if(!worker.available())throw error(HttpStatus.SERVICE_UNAVAILABLE,"Translation provider is not configured");
        // Serialize new jobs per book: duplicate requests do not consume another slot.
        Long daily=jdbc.queryForObject("""
            select count(*) from chapter_translations t join chapters c on c.id=t.chapter_id
            where c.book_id=? and t.origin='ai' and t.created_at>=now()-interval '24 hours'
            """,Long.class,book);
        if(daily!=null&&daily>=20)throw error(HttpStatus.TOO_MANY_REQUESTS,"Daily book translation request limit reached");
        jdbc.update("""
            insert into chapter_translations(id,chapter_id,source_revision,target_language,origin,status)
            values (?,?,?,?,'ai','pending') on conflict(chapter_id,source_revision,target_language) do nothing
            """,UUID.randomUUID(),chapter,source.revision(),target);
        return find(chapter,source.revision(),target);
    }

    private Source published(UUID book,UUID chapter) {
        return published(book,chapter,false);
    }
    private Source published(UUID book,UUID chapter,boolean lock){
        String language=one(jdbc.query("select b.language from books b join accounts a on a.id=b.author_id where b.id=? and b.status='published' and a.status='active'"+(lock?" for update of b":" for share of b"),(rs,n)->rs.getString(1),book));
        int revision=one(jdbc.query("select published_revision from chapters where book_id=? and id=? and published_revision is not null",
            (rs,n)->rs.getInt(1),book,chapter));
        return new Source(revision,language,allowed(book));
    }
    private boolean allowed(UUID book){return Boolean.TRUE.equals(jdbc.queryForObject(
        "select coalesce((select allow_ai from book_translation_policy where book_id=?),false)",Boolean.class,book));}
    private String ownBook(UUID account,UUID book,boolean lock){
        return one(jdbc.query("select language from books where id=? and author_id=?"+(lock?" for update":""),(rs,n)->rs.getString(1),book,account));
    }
    private void ownChapter(UUID book,UUID chapter){
        one(jdbc.query("select id from chapters where book_id=? and id=?",(rs,n)->rs.getObject(1,UUID.class),book,chapter));
    }
    private Translation find(UUID chapter,int revision,String target){
        return one(jdbc.query("select * from chapter_translations where chapter_id=? and source_revision=? and target_language=?",
            TranslationController::mapTranslation,chapter,revision,target));
    }
    private static String language(String requested,String source){
        String t=requested.toLowerCase(Locale.ROOT);
        if(!LANGUAGES.contains(t)||source.toLowerCase(Locale.ROOT).split("-",2)[0].equals(t))
            throw error(HttpStatus.BAD_REQUEST,"Unsupported or identical target language");
        return t;
    }
    private static Translation mapTranslation(java.sql.ResultSet rs,int n)throws java.sql.SQLException{
        return new Translation(rs.getObject("id",UUID.class),rs.getInt("source_revision"),rs.getString("target_language"),
            rs.getString("origin"),rs.getString("status"),rs.getString("title"),rs.getString("body"),rs.getObject("updated_at",OffsetDateTime.class));
    }
    private static TranslationSummary mapSummary(java.sql.ResultSet rs,int n)throws java.sql.SQLException{
        return new TranslationSummary(rs.getString(1),rs.getString(2),rs.getString(3),rs.getInt(4));
    }
    private static <T> T one(List<T> rows){if(rows.isEmpty())throw error(HttpStatus.NOT_FOUND,"Not found");return rows.getFirst();}
    private static ResponseStatusException error(HttpStatus status,String reason){return new ResponseStatusException(status,reason);}
}
