package taleo.apiroot.api;

import java.time.LocalDate;
import java.time.ZoneId;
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
class DiscoveryController {
    private final JdbcTemplate jdbc;
    DiscoveryController(JdbcTemplate jdbc){this.jdbc=jdbc;}
    record BookResult(UUID id,String title,String description,String language,String authorHandle,String authorName,
        OffsetDateTime publishedAt,int score,List<String> tags) {}
    record Recommendation(UUID id,String title,String description,String language,String authorHandle,String authorName,
        OffsetDateTime publishedAt,int score,List<String> tags,List<String> matchedTags,boolean languageMatch,boolean followedAuthor,List<String> similarTags,List<String> feedbackTags,boolean moreLikeThis,int rankScore) {}
    record AuthorResult(String handle,String displayName,String bio) {}
    record Tags(@NotNull @Size(max=10) List<@NotBlank @Size(max=40) String> tags) {}
    record Preferences(@NotNull @Size(max=10) List<@NotBlank @Size(max=35) @Pattern(regexp="[a-zA-Z]{2,8}(-[a-zA-Z0-9]{1,8})*") String> languages,
        @NotNull @Size(max=20) List<@NotBlank @Size(max=40) String> tags,@NotNull Boolean useFollowing,
        @NotNull Boolean hideStarted,@NotNull Boolean languageOnly,@NotBlank @Size(max=80) String timezone,Boolean useReadingHistory) {}
    record Streak(int currentDays,int longestDays,long totalDays,String timezone) {}
    record ActivitySettings(@NotNull @Min(0) @Max(7) Integer weeklyGoalDays,@NotBlank @Size(max=80) String timezone) {}
    record ActivitySummary(LocalDate today,LocalDate weekStart,int activeDaysThisWeek,ActivitySettings settings,Streak streak,
        long booksWithProgress,long savedBooks,long highlights,long bookmarks) {}
    record BookAnalytics(UUID bookId,LocalDate from,LocalDate to,Long uniqueReaders,Long readerDays,long votes,long comments,
        boolean lowSampleSuppressed) {}

    record ChapterAnalytics(UUID chapterId,int ordinal,String title,Long uniqueReaders,Long openingChapterCohort,
        Long cohortReached,Integer cohortReachPercent,long votes,long comments,boolean lowSampleSuppressed) {}

    @PutMapping("/writer/books/{id}/tags")
    @Transactional
    Tags setTags(@AuthenticationPrincipal UUID account,@PathVariable UUID id,@Valid @RequestBody Tags input) {
        var status=jdbc.query("select status from books where id=? and author_id=? for update",(rs,n)->rs.getString(1),id,account);
        if(status.isEmpty())throw error(HttpStatus.NOT_FOUND,"Book not found");
        if(status.getFirst().equals("published"))throw error(HttpStatus.CONFLICT,"Unpublish before editing tags");
        var tags=normalized(input.tags());
        jdbc.update("delete from book_tags where book_id=?",id);
        for(String tag:tags)jdbc.update("insert into book_tags(book_id,tag) values (?,?)",id,tag);
        return new Tags(tags);
    }
    @GetMapping("/writer/books/{id}/tags")
    Tags writerTags(@AuthenticationPrincipal UUID account,@PathVariable UUID id) {
        ownedBook(account,id);
        return new Tags(jdbc.queryForList("select tag from book_tags where book_id=? order by tag",String.class,id));
    }

    record BrowseBook(UUID id,String title,String description,String language,String authorHandle,String authorName,
        OffsetDateTime publishedAt,long score,List<String> tags) {}
    record Facet(String name,long stories) {}
    record Facets(List<Facet> tags,List<Facet> languages) {}

    // Public catalog only; blocked and inactive authors never enter the candidate set.
    private static final String VISIBLE = """
        b.status='published' and b.moderation_state='clear' and a.status='active'
        and not exists(select 1 from account_blocks ab where (ab.blocker=? and ab.blocked=b.author_id)
          or (ab.blocked=? and ab.blocker=b.author_id))
        """;

    @GetMapping("/reader/discovery/facets")
    Facets facets(@AuthenticationPrincipal UUID account) {
        var mapper=(org.springframework.jdbc.core.RowMapper<Facet>)(rs,n)->new Facet(rs.getString(1),rs.getLong(2));
        var tags=jdbc.query("select t.tag,count(*) from book_tags t join books b on b.id=t.book_id join accounts a on a.id=b.author_id where "
            +VISIBLE+" group by t.tag order by count(*) desc,t.tag limit 60",mapper,account,account);
        var languages=jdbc.query("select lower(b.language),count(*) from books b join accounts a on a.id=b.author_id where "
            +VISIBLE+" group by lower(b.language) order by count(*) desc,lower(b.language) limit 60",mapper,account,account);
        return new Facets(tags,languages);
    }

    @GetMapping("/reader/discovery/books")
    List<BrowseBook> browse(@AuthenticationPrincipal UUID account,
        @RequestParam(defaultValue="") @Size(max=150) String q,
        @RequestParam(required=false) @Size(max=40) String tag,
        @RequestParam(required=false) @Size(max=35) String language,
        @RequestParam(required=false) @Size(max=32) String author,
        @RequestParam(defaultValue="newest") String sort,
        @RequestParam(required=false) Long afterScore,@RequestParam(required=false) UUID afterId,
        @RequestParam(defaultValue="20") @Min(1) @Max(100) int limit) {
        if((afterScore==null)!=(afterId==null))throw error(HttpStatus.BAD_REQUEST,"Provide both cursor fields");
        if(!List.of("newest","relevance","trending","top").contains(sort))throw error(HttpStatus.BAD_REQUEST,"Invalid discovery order");
        boolean ranked=sort.equals("trending")||sort.equals("top");
        String query=q.strip(), term=query.startsWith("@")?query.substring(1):query;
        String prefix=term.toLowerCase(Locale.ROOT).replace("!","!!").replace("%","!%").replace("_","!_")+"%";
        var args=new java.util.ArrayList<Object>();
        String score;
        if(ranked) {
            // One active non-author voter per book, not per chapter. No private read data is counted.
            score="""
                (select count(distinct v.account_id) from chapter_votes v join chapters ch on ch.id=v.chapter_id
                 join accounts va on va.id=v.account_id where ch.book_id=b.id and ch.published_revision is not null
                 and va.status='active' and v.account_id<>b.author_id
                """+(sort.equals("trending")?" and v.created_at>=now()-interval '7 days'":"")+")";
        } else if(sort.equals("relevance")&&!query.isBlank()){
            score="round(ts_rank(b.search_document,websearch_to_tsquery('simple',?))*1000000)::bigint"
                +" + case when p.handle like ? escape '!' then 1000000 else 0 end"
                +" + case when exists(select 1 from book_tags t where t.book_id=b.id and t.tag=?) then 1000000 else 0 end";
            args.add(term);args.add(prefix);args.add(term.toLowerCase(Locale.ROOT));
        } else score="floor(extract(epoch from b.published_at)*1000)::bigint";
        String sql="with candidate as (select b.id,b.title,b.description,b.language,p.handle,p.display_name,b.published_at,"
            +score+" as score,array(select t.tag from book_tags t where t.book_id=b.id order by t.tag) as tags"
            +" from books b join role_profiles p on p.account_id=b.author_id and p.role='writer' join accounts a on a.id=b.author_id where "+VISIBLE;
        args.add(account);args.add(account);
        if(!query.isBlank()){
            sql+=" and (b.search_document @@ websearch_to_tsquery('simple',?) or p.handle like ? escape '!'"
                +" or to_tsvector('simple',p.display_name) @@ websearch_to_tsquery('simple',?)"
                +" or exists(select 1 from book_tags t where t.book_id=b.id and t.tag like ? escape '!')"
                +" or lower(b.title) like ? escape '!')";
            args.add(term);args.add(prefix);args.add(term);args.add(prefix);args.add(prefix);
        }
        if(tag!=null&&!tag.isBlank()){sql+=" and exists(select 1 from book_tags t where t.book_id=b.id and t.tag=?)";args.add(tag.strip().toLowerCase(Locale.ROOT));}
        if(language!=null&&!language.isBlank()){sql+=" and lower(b.language)=?";args.add(language.strip().toLowerCase(Locale.ROOT));}
        if(author!=null&&!author.isBlank()){sql+=" and p.handle=?";args.add(author.strip().toLowerCase(Locale.ROOT));}
        sql+=") select * from candidate where true";
        if(ranked)sql+=" and score>0";
        if(afterScore!=null){sql+=" and (score,id)<(?,?)";args.add(afterScore);args.add(afterId);}
        args.add(limit);
        return jdbc.query(sql+" order by score desc,id desc limit ?",(rs,n)->new BrowseBook(rs.getObject(1,UUID.class),rs.getString(2),rs.getString(3),
            rs.getString(4),rs.getString(5),rs.getString(6),rs.getObject(7,OffsetDateTime.class),rs.getLong(8),strings(rs.getArray(9))),args.toArray());
    }

    @GetMapping("/reader/search/books")
    List<BookResult> search(@AuthenticationPrincipal UUID account,@RequestParam @NotBlank @Size(max=150) String q,
        @RequestParam(required=false) @Size(max=40) String tag,
        @RequestParam(required=false) Integer afterScore,@RequestParam(required=false) UUID afterId,
        @RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        cursor(afterScore,afterId);
        String sql="""
            with candidate as (
                select b.id,b.title,b.description,b.language,p.handle,p.display_name,b.published_at,
                round(ts_rank(b.search_document,websearch_to_tsquery('simple',?))*1000000)::int as score,
                array(select t.tag from book_tags t where t.book_id=b.id order by t.tag) as tags
                from books b join role_profiles p on p.account_id=b.author_id and p.role='writer' join accounts a on a.id=b.author_id
                where b.status='published' and a.status='active' and b.search_document @@ websearch_to_tsquery('simple',?)
                and not exists(select 1 from account_blocks ab where (ab.blocker=? and ab.blocked=b.author_id) or (ab.blocked=? and ab.blocker=b.author_id))
            """;
        var args=new java.util.ArrayList<Object>(List.of(q,q,account,account));
        if(tag!=null&&!tag.isBlank()){sql+=" and exists(select 1 from book_tags t where t.book_id=b.id and t.tag=?)";args.add(tag.strip().toLowerCase(Locale.ROOT));}
        sql+=") select * from candidate where true";
        if(afterScore!=null){sql+=" and (score,id)<(?,?)";args.add(afterScore);args.add(afterId);}
        args.add(limit);
        return jdbc.query(sql+" order by score desc,id desc limit ?",DiscoveryController::mapBook,args.toArray());
    }

    @GetMapping("/reader/search/authors")
    List<AuthorResult> authors(@AuthenticationPrincipal UUID account,@RequestParam(defaultValue="") @Size(max=100) String q,
        @RequestParam(required=false) @Size(max=32) String afterHandle,@RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        String escaped=q.strip().replaceFirst("^@","").toLowerCase(Locale.ROOT).replace("!","!!").replace("%","!%").replace("_","!_")+"%";
        String sql="""
            select p.handle,p.display_name,p.bio from role_profiles p join accounts a on a.id=p.account_id
            where p.role='writer' and a.status='active'
            and (p.handle like ? escape '!' or to_tsvector('simple',p.display_name) @@ websearch_to_tsquery('simple',?))
            and not exists(select 1 from account_blocks ab where (ab.blocker=? and ab.blocked=p.account_id) or (ab.blocked=? and ab.blocker=p.account_id))
            """;
        org.springframework.jdbc.core.RowMapper<AuthorResult> mapper=(rs,n)->new AuthorResult(rs.getString(1),rs.getString(2),rs.getString(3));
        return afterHandle==null?jdbc.query(sql+" order by p.handle limit ?",mapper,escaped,q,account,account,limit):
            jdbc.query(sql+" and p.handle>? order by p.handle limit ?",mapper,escaped,q,account,account,afterHandle,limit);
    }

    @GetMapping("/reader/discovery/preferences")
    Preferences preferences(@AuthenticationPrincipal UUID account) {
        var rows=jdbc.query("select languages,tags,use_following,hide_started,language_only,timezone,use_reading_history from reader_discovery_preferences where account_id=?",
            (rs,n)->new Preferences(strings(rs.getArray(1)),strings(rs.getArray(2)),rs.getBoolean(3),rs.getBoolean(4),rs.getBoolean(5),rs.getString(6),rs.getBoolean(7)),account);
        return rows.isEmpty()?new Preferences(List.of(),List.of(),true,false,false,"UTC",false):rows.getFirst();
    }

    @PutMapping("/reader/discovery/preferences")
    Preferences setPreferences(@AuthenticationPrincipal UUID account,@Valid @RequestBody Preferences input) {
        validateTimezone(input.timezone());
        var languages=normalized(input.languages());var tags=normalized(input.tags());
        if(input.languageOnly()&&languages.isEmpty())throw error(HttpStatus.BAD_REQUEST,"Select at least one language");
        jdbc.update(con->{
            var ps=con.prepareStatement("""
                insert into reader_discovery_preferences(account_id,languages,tags,use_following,hide_started,language_only,timezone,use_reading_history)
                values (?,?,?,?,?,?,?,?) on conflict(account_id) do update set languages=excluded.languages,tags=excluded.tags,
                use_following=excluded.use_following,hide_started=excluded.hide_started,language_only=excluded.language_only,timezone=excluded.timezone,
                use_reading_history=coalesce(?,reader_discovery_preferences.use_reading_history)
                """);
            ps.setObject(1,account);ps.setArray(2,con.createArrayOf("varchar",languages.toArray(String[]::new)));
            ps.setArray(3,con.createArrayOf("varchar",tags.toArray(String[]::new)));ps.setBoolean(4,input.useFollowing());
            ps.setBoolean(5,input.hideStarted());ps.setBoolean(6,input.languageOnly());ps.setString(7,input.timezone());ps.setBoolean(8,Boolean.TRUE.equals(input.useReadingHistory()));
            ps.setObject(9,input.useReadingHistory(),java.sql.Types.BOOLEAN);return ps;
        });
        return preferences(account);
    }

    @GetMapping("/reader/recommendations")
    List<Recommendation> recommendations(@AuthenticationPrincipal UUID account,
        @RequestParam(required=false) Integer afterScore,@RequestParam(required=false) UUID afterId,
        @RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        cursor(afterScore,afterId);
        String sql="""
            with prefs as (
                select coalesce(p.languages,'{}'::varchar[]) as languages,coalesce(p.tags,'{}'::varchar[]) as tags,
                coalesce(p.use_following,true) as use_following,coalesce(p.hide_started,false) as hide_started,
                coalesce(p.language_only,false) as language_only,coalesce(p.use_reading_history,false) as use_history,a.id as reader_id
                from (select cast(? as uuid) as id) a left join reader_discovery_preferences p on p.account_id=a.id
            ), recent as (
                -- One bounded, account-scoped lookup using reading_progress_recent_idx.
                select r.book_id
                from prefs p join reading_progress r on r.account_id=p.reader_id
                join books b on b.id=r.book_id join accounts a on a.id=b.author_id
                where p.use_history and r.position>0 and r.updated_at>=now()-interval '90 days'
                and b.status='published' and b.moderation_state='clear' and a.status='active'
                and not exists(select 1 from account_blocks ab where
                    (ab.blocker=p.reader_id and ab.blocked=b.author_id) or (ab.blocked=p.reader_id and ab.blocker=b.author_id))
                order by r.updated_at desc,r.book_id desc limit 30
            ), affinity as (
                select t.tag,count(*) as frequency from recent r join book_tags t on t.book_id=r.book_id
                group by t.tag order by count(*) desc,t.tag limit 20
            ), expressed as (
                select f.book_id
                from prefs p join reader_recommendation_feedback f on f.account_id=p.reader_id
                join books b on b.id=f.book_id join accounts a on a.id=b.author_id
                where f.choice='more_like_this' and b.status='published' and b.moderation_state='clear' and a.status='active'
                and not exists(select 1 from account_blocks ab where
                    (ab.blocker=p.reader_id and ab.blocked=b.author_id) or (ab.blocked=p.reader_id and ab.blocker=b.author_id))
                and not exists(select 1 from reader_recommendation_feedback h where h.account_id=p.reader_id and h.author_id=b.author_id)
                order by f.updated_at desc,f.id desc limit 30
            ), explicit_affinity as (
                select t.tag,count(*) from expressed e join book_tags t on t.book_id=e.book_id
                group by t.tag order by count(*) desc,t.tag limit 20
            ), signals as (
                select b.id,b.title,b.description,b.language,wp.handle,wp.display_name,b.published_at,
                array(select t.tag from book_tags t where t.book_id=b.id order by t.tag) as tags,
                array(select t.tag from book_tags t where t.book_id=b.id and t.tag=any(p.tags) order by t.tag) as matched_tags,
                array(select t.tag from book_tags t join affinity af on af.tag=t.tag where t.book_id=b.id and not(t.tag=any(p.tags)) order by t.tag) as similar_tags,
                array(select t.tag from book_tags t join explicit_affinity af on af.tag=t.tag where t.book_id=b.id and not(t.tag=any(p.tags)) order by t.tag) as feedback_tags,
                exists(select 1 from reader_recommendation_feedback f where f.account_id=p.reader_id and f.book_id=b.id and f.choice='more_like_this') as more_like_this,
                lower(b.language)=any(p.languages) as language_match,
                (p.use_following and exists(select 1 from profile_follows f where f.follower_account=?
                    and f.follower_role='reader' and f.target_account=b.author_id and f.target_role='writer')) as followed_author
                from books b join role_profiles wp on wp.account_id=b.author_id and wp.role='writer' join accounts a on a.id=b.author_id cross join prefs p
                where b.status='published' and b.moderation_state='clear' and a.status='active' and b.author_id<>?
                and not exists(select 1 from reader_recommendation_feedback f where f.account_id=p.reader_id
                    and ((f.book_id=b.id and f.choice='not_interested') or (f.author_id=b.author_id and f.choice='hide_author')))
                and (not p.language_only or lower(b.language)=any(p.languages))
                and (not p.hide_started or not exists(select 1 from reading_progress r where r.account_id=? and r.book_id=b.id and r.position>0))
                and not exists(select 1 from account_blocks ab where (ab.blocker=? and ab.blocked=b.author_id) or (ab.blocked=? and ab.blocker=b.author_id))
            ), weighted as (
                select *, (3*cardinality(matched_tags)+case when language_match then 2 else 0 end
                    +case when followed_author then 4 else 0 end + least(6,cardinality(similar_tags))
                    + least(8,2*cardinality(feedback_tags)))::int as score from signals
            ), candidate as (
                select *, (score*100000+floor(extract(epoch from published_at)/86400))::int as rank_score from weighted
            ) select * from candidate where true
            """;
        var args=new java.util.ArrayList<Object>(List.of(account,account,account,account,account,account));
        if(afterScore!=null){sql+=" and (rank_score,id)<(?,?)";args.add(afterScore);args.add(afterId);}
        args.add(limit);
        return jdbc.query(sql+" order by rank_score desc,id desc limit ?",(rs,n)->new Recommendation(
            rs.getObject("id",UUID.class),rs.getString("title"),rs.getString("description"),rs.getString("language"),
            rs.getString("handle"),rs.getString("display_name"),rs.getObject("published_at",OffsetDateTime.class),rs.getInt("score"),
            strings(rs.getArray("tags")),strings(rs.getArray("matched_tags")),rs.getBoolean("language_match"),rs.getBoolean("followed_author"),strings(rs.getArray("similar_tags")),strings(rs.getArray("feedback_tags")),rs.getBoolean("more_like_this"),rs.getInt("rank_score")),args.toArray());
    }

    @GetMapping("/reader/activity/settings")
    ActivitySettings activitySettings(@AuthenticationPrincipal UUID account) {
        var rows=jdbc.query("select weekly_goal_days,timezone from reader_discovery_preferences where account_id=?",
            (rs,n)->new ActivitySettings(rs.getInt(1),rs.getString(2)),account);
        return rows.isEmpty()?new ActivitySettings(0,"UTC"):rows.getFirst();
    }
    @PutMapping("/reader/activity/settings")
    ActivitySettings setActivitySettings(@AuthenticationPrincipal UUID account,@Valid @RequestBody ActivitySettings input) {
        validateTimezone(input.timezone());
        jdbc.update("""
            insert into reader_discovery_preferences(account_id,weekly_goal_days,timezone) values (?,?,?)
            on conflict(account_id) do update set weekly_goal_days=excluded.weekly_goal_days,timezone=excluded.timezone
            """,account,input.weeklyGoalDays(),input.timezone());
        return activitySettings(account);
    }

    @GetMapping("/reader/activity")
    ActivitySummary activity(@AuthenticationPrincipal UUID account) {
        ActivitySettings settings=activitySettings(account);
        LocalDate today=LocalDate.now(ZoneId.of(settings.timezone()));
        LocalDate weekStart=today.with(java.time.temporal.TemporalAdjusters.previousOrSame(java.time.DayOfWeek.MONDAY));
        Streak streak=streakFor(account,settings.timezone(),today);
        return jdbc.queryForObject("""
            select (select count(*) from reading_days where account_id=? and day between ? and ?),
            (select count(*) from reading_progress where account_id=?),
            (select count(*) from reader_library where account_id=?),
            (select count(*) from reading_annotations where account_id=? and kind='highlight'),
            (select count(*) from reading_annotations where account_id=? and kind='bookmark')
            """,(rs,n)->new ActivitySummary(today,weekStart,rs.getInt(1),settings,streak,rs.getLong(2),rs.getLong(3),rs.getLong(4),rs.getLong(5)),
            account,weekStart,today,account,account,account,account);
    }

    @GetMapping("/reader/streak")
    Streak streak(@AuthenticationPrincipal UUID account) {
        String zone=preferences(account).timezone();
        return streakFor(account,zone,LocalDate.now(ZoneId.of(zone)));
    }
    private Streak streakFor(UUID account,String zone,LocalDate today) {
        // Consecutive-day islands are derived in SQL; no unbounded day list is loaded into JVM memory.
        return jdbc.queryForObject("""
            with numbered as (
                select day,day-(row_number() over(order by day))::int as island from reading_days where account_id=? and day<=?
            ), runs as (
                select max(day) as last_day,count(*)::int as len from numbered group by island
            )
            select coalesce(max(len) filter(where last_day>=?),0),coalesce(max(len),0),coalesce(sum(len),0) from runs
            """,(rs,n)->new Streak(rs.getInt(1),rs.getInt(2),rs.getLong(3),zone),account,today,today.minusDays(1));
    }

    @GetMapping("/reader/streak/calendar")
    List<LocalDate> calendar(@AuthenticationPrincipal UUID account,@RequestParam LocalDate from,@RequestParam LocalDate to) {
        range(from,to);
        return jdbc.query("select day from reading_days where account_id=? and day between ? and ? order by day",
            (rs,n)->rs.getObject(1,LocalDate.class),account,from,to);
    }
    @DeleteMapping("/reader/streak")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void clearStreak(@AuthenticationPrincipal UUID account){jdbc.update("delete from reading_days where account_id=?",account);}

    @GetMapping("/writer/books/{id}/analytics")
    BookAnalytics analytics(@AuthenticationPrincipal UUID account,@PathVariable UUID id,@RequestParam LocalDate from,@RequestParam LocalDate to) {
        ownedBook(account,id);range(from,to);
        return jdbc.queryForObject("""
            select count(distinct account_id),count(*),
            (select count(*) from chapter_votes v join chapters c on c.id=v.chapter_id where c.book_id=? and v.created_at>=? and v.created_at<?),
            (select count(*) from chapter_comments c where c.book_id=? and c.deleted_at is null and c.created_at>=? and c.created_at<?)
            from book_reader_days where book_id=? and day between ? and ?
            """,(rs,n)->{
                long readers=rs.getLong(1);boolean suppressed=readers<5;
                return new BookAnalytics(id,from,to,suppressed?null:readers,suppressed?null:rs.getLong(2),rs.getLong(3),rs.getLong(4),suppressed);
            },id,from.atStartOfDay().atOffset(java.time.ZoneOffset.UTC),to.plusDays(1).atStartOfDay().atOffset(java.time.ZoneOffset.UTC),
              id,from.atStartOfDay().atOffset(java.time.ZoneOffset.UTC),to.plusDays(1).atStartOfDay().atOffset(java.time.ZoneOffset.UTC),
              id,from,to);
    }

    // Only daily, qualifying, aggregated cohort reach is exposed; no names, identities or individual timelines.
    @GetMapping("/writer/books/{id}/analytics/chapters")
    List<ChapterAnalytics> chapterAnalytics(@AuthenticationPrincipal UUID account,@PathVariable UUID id,
        @RequestParam LocalDate from,@RequestParam LocalDate to,
        @RequestParam(defaultValue="0") @Min(0) int afterOrdinal,@RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        ownedBook(account,id);range(from,to);
        var start=from.atStartOfDay().atOffset(java.time.ZoneOffset.UTC);
        var end=to.plusDays(1).atStartOfDay().atOffset(java.time.ZoneOffset.UTC);
        return jdbc.query("""
            with published as (
                select c.id,c.ordinal,r.title,c.published_revision
                from chapters c join chapter_revisions r on r.chapter_id=c.id and r.revision=c.published_revision
                where c.book_id=?
            ), opening as (
                select id from published order by ordinal limit 1
            ), cohort as (
                select d.account_id,min(d.day) as first_day from chapter_reader_days d
                where d.book_id=? and d.chapter_id=(select id from opening) and d.day between ? and ?
                group by d.account_id
            ), audience as (
                select d.chapter_id,count(distinct d.account_id) as readers,
                    count(distinct d.account_id) filter(where co.account_id is not null and d.day>=co.first_day) as reached
                from chapter_reader_days d left join cohort co on co.account_id=d.account_id
                where d.book_id=? and d.day between ? and ? group by d.chapter_id
            ), votes as (
                select v.chapter_id,count(*) as total from chapter_votes v join published p on p.id=v.chapter_id
                where v.created_at>=? and v.created_at<? group by v.chapter_id
            ), comments as (
                select c.chapter_id,count(*) as total from chapter_comments c join published p on p.id=c.chapter_id
                where c.deleted_at is null and c.created_at>=? and c.created_at<? group by c.chapter_id
            )
            select p.id,p.ordinal,p.title,coalesce(a.readers,0),
                (select count(*) from cohort),coalesce(a.reached,0),coalesce(v.total,0),coalesce(c.total,0)
            from published p left join audience a on a.chapter_id=p.id left join votes v on v.chapter_id=p.id
            left join comments c on c.chapter_id=p.id where p.ordinal>? order by p.ordinal limit ?
            """,(rs,n)->{
                long readers=rs.getLong(4),cohort=rs.getLong(5),reached=rs.getLong(6);
                // Hide small cohorts and small reached groups, including small complementary dropoffs.
                boolean showReach=cohort>=5&&reached>=5&&(cohort==reached||cohort-reached>=5);
                return new ChapterAnalytics(rs.getObject(1,UUID.class),rs.getInt(2),rs.getString(3),
                    readers>=5?readers:null,cohort>=5?cohort:null,showReach?reached:null,
                    showReach?(int)Math.round(100.0*reached/cohort):null,rs.getLong(7),rs.getLong(8),readers<5||!showReach);
            },id,id,from,to,id,from,to,start,end,start,end,afterOrdinal,limit);
    }

    private void validateTimezone(String zone) {
        try{ZoneId.of(zone);}catch(java.time.DateTimeException e){throw error(HttpStatus.BAD_REQUEST,"Invalid timezone");}
        if(!Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from pg_timezone_names where name=?)",Boolean.class,zone)))
            throw error(HttpStatus.BAD_REQUEST,"Unsupported timezone");
    }
    private void ownedBook(UUID account,UUID book) {
        if(!Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from books where id=? and author_id=?)",Boolean.class,book,account)))
            throw error(HttpStatus.NOT_FOUND,"Book not found");
    }
    private static void range(LocalDate from,LocalDate to){
        if(to.isBefore(from)||java.time.temporal.ChronoUnit.DAYS.between(from,to)>365)throw error(HttpStatus.BAD_REQUEST,"Invalid date range (maximum 366 days)");
    }
    private static void cursor(Integer score,UUID id){if((score==null)!=(id==null))throw error(HttpStatus.BAD_REQUEST,"Provide both cursor fields");}
    private static List<String> normalized(List<String> values){return values.stream().map(s->s.strip().toLowerCase(Locale.ROOT)).distinct().sorted().toList();}
    private static List<String> strings(java.sql.Array array)throws java.sql.SQLException{
        return java.util.Arrays.asList((String[])array.getArray());
    }
    private static BookResult mapBook(java.sql.ResultSet rs,int n)throws java.sql.SQLException {
        return new BookResult(rs.getObject(1,UUID.class),rs.getString(2),rs.getString(3),rs.getString(4),rs.getString(5),
            rs.getString(6),rs.getObject(7,OffsetDateTime.class),rs.getInt(8),strings(rs.getArray(9)));
    }
    private static ResponseStatusException error(HttpStatus status,String reason){return new ResponseStatusException(status,reason);}
}
