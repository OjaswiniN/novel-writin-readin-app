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
@RequestMapping("/api/v1/social/{role}")
class SocialController {
    private final JdbcTemplate jdbc;
    private final PrivacyRules privacy;
    SocialController(JdbcTemplate jdbc,PrivacyRules privacy) {this.jdbc=jdbc;this.privacy=privacy;}
    record Target(UUID account,String role) {}
    record PublicProfile(String role,String handle,String displayName) {}
    record FollowStats(long followers,long following,boolean followedByMe) {}
    record Snapshot(int revision,int length) {}
    record CommentInput(@NotNull @Min(1) Integer chapterRevision,@NotBlank @Size(max=4000) String body,
        @NotNull Boolean anonymous,UUID parentId,@Min(0) Integer startOffset,@Min(1) Integer endOffset) {}
    record Comment(UUID id,UUID parentId,int chapterRevision,String body,boolean anonymous,boolean deleted,
        String authorRole,String authorHandle,String authorName,Integer startOffset,Integer endOffset,
        boolean mine,long likes,long awards,boolean likedByMe,OffsetDateTime createdAt) {}
    record VoteInput(@NotNull Boolean anonymous) {}
    record VoteStats(long votes,boolean votedByMe,Boolean anonymous) {}
    record AwardCount(String award,long count,boolean givenByMe) {}
    record CommentOwner(UUID account,String role,UUID book,UUID chapter,int revision,boolean deleted) {}

    @PutMapping("/follows/{targetRole}/{handle}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void follow(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable String targetRole,@PathVariable String handle) {
        profile(account,role);Target target=target(targetRole,handle);
        if(account.equals(target.account())) throw error(HttpStatus.BAD_REQUEST,"Cannot follow your own account");
        privacy.checkPair(account,target.account());
        jdbc.update("insert into profile_follows(follower_account,follower_role,target_account,target_role) values (?,?,?,?) on conflict do nothing",
            account,role,target.account(),target.role());
    }

    @DeleteMapping("/follows/{targetRole}/{handle}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void unfollow(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable String targetRole,@PathVariable String handle) {
        profile(account,role);Target target=target(targetRole,handle);
        jdbc.update("delete from profile_follows where follower_account=? and follower_role=? and target_account=? and target_role=?",
            account,role,target.account(),target.role());
    }

    @GetMapping("/profiles/{targetRole}/{handle}/follow-stats")
    FollowStats followStats(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable String targetRole,@PathVariable String handle) {
        profile(account,role);Target t=target(targetRole,handle);
        return jdbc.queryForObject("""
            select (select count(*) from profile_follows where target_account=? and target_role=?),
                   (select count(*) from profile_follows where follower_account=? and follower_role=?),
                   exists(select 1 from profile_follows where follower_account=? and follower_role=? and target_account=? and target_role=?)
            """,(rs,n)->new FollowStats(rs.getLong(1),rs.getLong(2),rs.getBoolean(3)),
            t.account(),t.role(),t.account(),t.role(),account,role,t.account(),t.role());
    }

    record Publication(UUID id,UUID bookId,UUID chapterId,String bookTitle,String chapterTitle,
                       String authorHandle,String authorName,OffsetDateTime createdAt) {}

    @GetMapping("/following/publications")
    List<Publication> publications(@AuthenticationPrincipal UUID account,@PathVariable String role,
        @RequestParam(required=false) OffsetDateTime before,@RequestParam(required=false) UUID beforeId,
        @RequestParam(defaultValue="20") @Min(1) @Max(100) int limit) {
        profile(account,role);
        if((before==null)!=(beforeId==null)) throw error(HttpStatus.BAD_REQUEST,"Provide both cursor fields");
        String sql="select * from following_publications where account_id=? and profile_role=?";
        var args=new java.util.ArrayList<Object>();args.add(account);args.add(role);
        if(before!=null){sql+=" and (created_at,id)<(?,?)";args.add(before);args.add(beforeId);}
        args.add(limit);
        return jdbc.query(sql+" order by created_at desc,id desc limit ?",(rs,n)->new Publication(
            rs.getObject("id",UUID.class),rs.getObject("book_id",UUID.class),rs.getObject("chapter_id",UUID.class),
            rs.getString("book_title"),rs.getString("chapter_title"),rs.getString("author_handle"),
            rs.getString("author_name"),rs.getObject("created_at",OffsetDateTime.class)),args.toArray());
    }

    @GetMapping("/following")
    List<PublicProfile> following(@AuthenticationPrincipal UUID account,@PathVariable String role,
        @RequestParam(required=false) String afterRole,@RequestParam(required=false) String afterHandle,
        @RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        profile(account,role);
        if((afterRole==null)!=(afterHandle==null)) throw error(HttpStatus.BAD_REQUEST,"Provide both cursor fields");
        String sql="""
            select p.role,p.handle,p.display_name from profile_follows f
            join role_profiles p on p.account_id=f.target_account and p.role=f.target_role
            where f.follower_account=? and f.follower_role=?
            """;
        org.springframework.jdbc.core.RowMapper<PublicProfile> mapper=(rs,n)->new PublicProfile(rs.getString(1),rs.getString(2),rs.getString(3));
        return afterRole==null ? jdbc.query(sql+" order by p.role,p.handle limit ?",mapper,account,role,limit):
            jdbc.query(sql+" and (p.role,p.handle)>(?,?) order by p.role,p.handle limit ?",mapper,account,role,afterRole,afterHandle,limit);
    }

    @PostMapping("/books/{book}/chapters/{chapter}/comments")
    @Transactional
    @ResponseStatus(HttpStatus.CREATED)
    Comment createComment(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID book,
        @PathVariable UUID chapter,@Valid @RequestBody CommentInput input) {
        profile(account,role);Snapshot snapshot=snapshot(book,chapter);
        if(snapshot.revision()!=input.chapterRevision()) throw error(HttpStatus.CONFLICT,"Chapter revision changed");
        if((input.startOffset()==null)!=(input.endOffset()==null) ||
            (input.startOffset()!=null && (input.endOffset()<=input.startOffset() || input.endOffset()>snapshot.length() || input.parentId()!=null)))
            throw error(HttpStatus.BAD_REQUEST,"Invalid inline range");
        if(input.parentId()!=null) {
            one(jdbc.query("""
                select id from chapter_comments where id=? and chapter_id=? and chapter_revision=? and deleted_at is null
                """,(rs,n)->rs.getObject(1,UUID.class),input.parentId(),chapter,snapshot.revision()));
        }
        UUID id=UUID.randomUUID();
        jdbc.update("""
            insert into chapter_comments(id,book_id,chapter_id,chapter_revision,author_account,author_role,parent_id,body,anonymous,start_offset,end_offset)
            values (?,?,?,?,?,?,?,?,?,?,?)
            """,id,book,chapter,snapshot.revision(),account,role,input.parentId(),input.body().strip(),input.anonymous(),input.startOffset(),input.endOffset());
        return one(jdbc.query(commentSql()+" where c.id=?",SocialController::mapComment,account,role,account,id));
    }

    @GetMapping("/books/{book}/chapters/{chapter}/comments")
    @Transactional
    List<Comment> comments(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID book,
        @PathVariable UUID chapter,@RequestParam(required=false) UUID parentId,
        @RequestParam(required=false) OffsetDateTime before,@RequestParam(required=false) UUID beforeId,
        @RequestParam(required=false) @Min(1) Integer expectedRevision,
        @RequestParam(required=false) @Min(0) Integer startOffset,
        @RequestParam(required=false) @Min(1) Integer endOffset,
        @RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        profile(account,role);Snapshot s=snapshot(book,chapter);
        if(expectedRevision!=null&&expectedRevision!=s.revision())throw error(HttpStatus.CONFLICT,"Chapter revision changed");
        if((before==null)!=(beforeId==null)) throw error(HttpStatus.BAD_REQUEST,"Provide both cursor fields");
        if((startOffset==null)!=(endOffset==null)||(startOffset!=null&&(parentId!=null||endOffset<=startOffset||endOffset>s.length())))
            throw error(HttpStatus.BAD_REQUEST,"Invalid inline range");
        String sql=commentSql()+" where c.chapter_id=? and c.chapter_revision=? and c.parent_id is not distinct from cast(? as uuid)";
        var args=new java.util.ArrayList<Object>();
        java.util.Collections.addAll(args,account,role,account,chapter,s.revision(),parentId);
        if(startOffset!=null){sql+=" and c.start_offset=? and c.end_offset=?";args.add(startOffset);args.add(endOffset);}
        if(before!=null){sql+=" and (c.created_at,c.id)<(?,?)";args.add(before);args.add(beforeId);}
        args.add(limit);
        return jdbc.query(sql+" order by c.created_at desc,c.id desc limit ?",SocialController::mapComment,args.toArray());
    }

    @DeleteMapping("/comments/{id}")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteComment(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id) {
        profile(account,role);
        CommentOwner c=commentOwner(id);
        boolean own=c.account().equals(account)&&c.role().equals(role);
        boolean moderator=role.equals("writer") && Boolean.TRUE.equals(jdbc.queryForObject(
            "select exists(select 1 from books where id=? and author_id=?)",Boolean.class,c.book(),account));
        if(!own&&!moderator) throw error(HttpStatus.NOT_FOUND,"Comment not found");
        jdbc.update("update chapter_comments set body='',deleted_at=now() where id=? and deleted_at is null",id);
    }

    @PutMapping("/comments/{id}/like")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void like(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id) {
        profile(account,role);activeComment(id);
        jdbc.update("insert into comment_likes(comment_id,account_id) values (?,?) on conflict do nothing",id,account);
    }

    @DeleteMapping("/comments/{id}/like")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void unlike(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id) {
        profile(account,role);
        jdbc.update("delete from comment_likes where comment_id=? and account_id=?",id,account);
    }

    @GetMapping("/awards")
    List<String> awardCatalog(@PathVariable String role) {
        validateRole(role);
        return List.of("heart","spark","ink","applause","gem");
    }

    @GetMapping("/comments/{id}/awards")
    @Transactional
    List<AwardCount> awardCounts(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id) {
        profile(account,role);activeComment(id);
        return jdbc.query("select award,count(*),bool_or(account_id=?) from comment_awards where comment_id=? group by award order by award",
            (rs,n)->new AwardCount(rs.getString(1),rs.getLong(2),rs.getBoolean(3)),account,id);
    }

    @PutMapping("/comments/{id}/awards/{award}")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void award(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id,@PathVariable String award) {
        profile(account,role);
        if(!awardCatalog(role).contains(award)) throw error(HttpStatus.BAD_REQUEST,"Unknown free award");
        CommentOwner c=activeComment(id);
        if(c.account().equals(account)) throw error(HttpStatus.BAD_REQUEST,"Cannot award your own comment");
        jdbc.update("insert into comment_awards(comment_id,account_id,award) values (?,?,?) on conflict do nothing",id,account,award);
    }

    @DeleteMapping("/comments/{id}/awards/{award}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void removeAward(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id,@PathVariable String award) {
        profile(account,role);
        jdbc.update("delete from comment_awards where comment_id=? and account_id=? and award=?",id,account,award);
    }

    @GetMapping("/books/{book}/chapters/{chapter}/vote")
    @Transactional
    VoteStats votes(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID book,@PathVariable UUID chapter) {
        profile(account,role);snapshot(book,chapter);
        return voteStats(account,role,chapter);
    }

    @PutMapping("/books/{book}/chapters/{chapter}/vote")
    @Transactional
    VoteStats vote(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID book,@PathVariable UUID chapter,
        @Valid @RequestBody VoteInput input) {
        profile(account,role);snapshot(book,chapter);
        int changed=jdbc.update("""
            insert into chapter_votes(chapter_id,account_id,profile_role,anonymous) values (?,?,?,?)
            on conflict(chapter_id,account_id) do update set anonymous=excluded.anonymous
            where chapter_votes.profile_role=excluded.profile_role
            """,chapter,account,role,input.anonymous());
        if(changed==0) throw error(HttpStatus.CONFLICT,"Vote already exists in another profile");
        return voteStats(account,role,chapter);
    }

    @DeleteMapping("/books/{book}/chapters/{chapter}/vote")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void unvote(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID book,@PathVariable UUID chapter) {
        profile(account,role);
        jdbc.update("delete from chapter_votes where chapter_id=? and account_id=? and profile_role=? and exists(select 1 from chapters where id=? and book_id=?)",
            chapter,account,role,chapter,book);
    }

    private VoteStats voteStats(UUID account,String role,UUID chapter) {
        return jdbc.queryForObject("""
            select count(*),coalesce(bool_or(account_id=? and profile_role=?),false),
            bool_or(anonymous) filter(where account_id=? and profile_role=?) from chapter_votes where chapter_id=?
            """,(rs,n)->new VoteStats(rs.getLong(1),rs.getBoolean(2),rs.getObject(3,Boolean.class)),
            account,role,account,role,chapter);
    }

    private Snapshot snapshot(UUID book,UUID chapter) {
        one(jdbc.query("select id from books where id=? and status='published' for share",(rs,n)->rs.getObject(1,UUID.class),book));
        return one(jdbc.query("""
            select r.revision,char_length(r.body) from chapters c join chapter_revisions r
            on r.chapter_id=c.id and r.revision=c.published_revision where c.book_id=? and c.id=?
            """,(rs,n)->new Snapshot(rs.getInt(1),rs.getInt(2)),book,chapter));
    }
    private CommentOwner commentOwner(UUID id) {
        return one(jdbc.query("select author_account,author_role,book_id,chapter_id,chapter_revision,deleted_at is not null from chapter_comments where id=?",
            (rs,n)->new CommentOwner(rs.getObject(1,UUID.class),rs.getString(2),rs.getObject(3,UUID.class),
                rs.getObject(4,UUID.class),rs.getInt(5),rs.getBoolean(6)),id));
    }
    private CommentOwner activeComment(UUID id) {
        CommentOwner c=commentOwner(id);
        Snapshot s=snapshot(c.book(),c.chapter());
        // Lock after the book lock, and recheck deletion to serialize reactions with moderation.
        boolean deleted=one(jdbc.query("select deleted_at is not null from chapter_comments where id=? for update",(rs,n)->rs.getBoolean(1),id));
        if(deleted || c.revision()!=s.revision()) throw error(HttpStatus.NOT_FOUND,"Comment not available");
        return c;
    }
    private static String commentSql() {
        return """
            select c.id,c.parent_id,c.chapter_revision,case when c.deleted_at is null then c.body else null end,
            c.anonymous,c.deleted_at is not null,
            case when not c.anonymous and c.deleted_at is null then p.role end,
            case when not c.anonymous and c.deleted_at is null then p.handle end,
            case when not c.anonymous and c.deleted_at is null then p.display_name end,
            c.start_offset,c.end_offset,(c.author_account=? and c.author_role=?),
            case when c.deleted_at is null then (select count(*) from comment_likes l where l.comment_id=c.id) else 0 end,
            case when c.deleted_at is null then (select count(*) from comment_awards a where a.comment_id=c.id) else 0 end,
            (c.deleted_at is null and exists(select 1 from comment_likes l where l.comment_id=c.id and l.account_id=?)),
            c.created_at from chapter_comments c join role_profiles p on p.account_id=c.author_account and p.role=c.author_role
            """;
    }
    private static Comment mapComment(java.sql.ResultSet rs,int n) throws java.sql.SQLException {
        return new Comment(rs.getObject(1,UUID.class),rs.getObject(2,UUID.class),rs.getInt(3),rs.getString(4),rs.getBoolean(5),
            rs.getBoolean(6),rs.getString(7),rs.getString(8),rs.getString(9),rs.getObject(10,Integer.class),rs.getObject(11,Integer.class),
            rs.getBoolean(12),rs.getLong(13),rs.getLong(14),rs.getBoolean(15),rs.getObject(16,OffsetDateTime.class));
    }
    private void profile(UUID account,String role) {
        validateRole(role);
        if(!Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from role_profiles where account_id=? and role=?)",Boolean.class,account,role)))
            throw error(HttpStatus.FORBIDDEN,"Create this profile first");
    }
    private Target target(String role,String handle) {
        validateRole(role);
        return one(jdbc.query("select account_id,role from role_profiles where role=? and handle=?",
            (rs,n)->new Target(rs.getObject(1,UUID.class),rs.getString(2)),role,handle.toLowerCase(Locale.ROOT)));
    }
    private static void validateRole(String role) {
        if(!role.equals("reader")&&!role.equals("writer")) throw error(HttpStatus.BAD_REQUEST,"Invalid role");
    }
    private static <T> T one(List<T> rows) {
        if(rows.isEmpty()) throw error(HttpStatus.NOT_FOUND,"Not found");
        return rows.getFirst();
    }
    private static ResponseStatusException error(HttpStatus status,String reason) {return new ResponseStatusException(status,reason);}
}
