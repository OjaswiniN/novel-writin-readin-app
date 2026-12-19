package taleo.apiroot.api;

import java.time.OffsetDateTime;
import java.util.List;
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
class PublishingController {
    private final JdbcTemplate jdbc;
    PublishingController(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    record BookInput(@NotBlank @Size(max=200) String title,
                     @NotNull @Size(max=4000) String description,
                     @NotBlank @Pattern(regexp="[a-zA-Z]{2,8}(-[a-zA-Z0-9]{1,8})*") @Size(max=35) String language) {}
    record Book(UUID id,String title,String description,String language,String status,
                OffsetDateTime updatedAt,OffsetDateTime publishedAt) {}
    record PublicBook(UUID id,String title,String description,String language,String authorHandle,
                      String authorName,OffsetDateTime publishedAt) {}
    record ChapterInput(@NotBlank @Size(max=200) String title,
                        @NotNull @Size(max=200000) String body) {}
    record SaveInput(@NotNull @Min(1) Integer expectedRevision,
                     @NotBlank @Size(max=200) String title,
                     @NotNull @Size(max=200000) String body) {}
    record PublishInput(@NotNull @Min(1) Integer expectedRevision) {}
    record ChapterSummary(UUID id,int ordinal,String title,int draftRevision,Integer publishedRevision) {}
    record Chapter(UUID id,int ordinal,int revision,String title,String body,OffsetDateTime savedAt) {}
    record Revision(int revision,String title,OffsetDateTime savedAt) {}
    record PublicChapter(UUID id,int ordinal,String title) {}

    @PostMapping("/writer/books")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    Book create(@AuthenticationPrincipal UUID owner,@Valid @RequestBody BookInput input) {
        if (!Boolean.TRUE.equals(jdbc.queryForObject(
            "select exists(select 1 from role_profiles where account_id=? and role='writer')",Boolean.class,owner)))
            throw error(HttpStatus.FORBIDDEN,"Create a writer profile first");
        UUID id=UUID.randomUUID();
        jdbc.update("insert into books(id,author_id,title,description,language) values (?,?,?,?,?)",
            id,owner,input.title().strip(),input.description(),input.language());
        return book(owner,id,false);
    }

    @GetMapping("/writer/books")
    List<Book> ownedBooks(@AuthenticationPrincipal UUID owner,
        @RequestParam(required=false) UUID after,@RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        String sql="select * from books where author_id=?";
        if (after==null) return jdbc.query(sql+" order by id limit ?",PublishingController::mapBook,owner,limit);
        return jdbc.query(sql+" and id>? order by id limit ?",PublishingController::mapBook,owner,after,limit);
    }

    @GetMapping("/writer/books/{id}")
    Book ownedBook(@AuthenticationPrincipal UUID owner,@PathVariable UUID id) { return book(owner,id,false); }

    @PutMapping("/writer/books/{id}")
    @Transactional
    Book updateBook(@AuthenticationPrincipal UUID owner,@PathVariable UUID id,@Valid @RequestBody BookInput input) {
        Book current=book(owner,id,true);
        if (current.status().equals("published")) throw error(HttpStatus.CONFLICT,"Unpublish before editing book metadata");
        jdbc.update("update books set title=?,description=?,language=?,updated_at=now() where id=?",
            input.title().strip(),input.description(),input.language(),id);
        return book(owner,id,false);
    }

    @PostMapping("/writer/books/{id}/publish")
    @Transactional
    Book publishBook(@AuthenticationPrincipal UUID owner,@PathVariable UUID id) {
        book(owner,id,true);
        if("blocked".equals(jdbc.queryForObject("select moderation_state from books where id=?",String.class,id)))
            throw error(HttpStatus.FORBIDDEN,"Book is blocked by moderation");
        if (!Boolean.TRUE.equals(jdbc.queryForObject(
            "select exists(select 1 from chapters where book_id=? and published_revision is not null)",Boolean.class,id)))
            throw error(HttpStatus.CONFLICT,"Publish at least one chapter first");
        jdbc.update("update books set status='published',published_at=coalesce(published_at,now()),updated_at=now() where id=?",id);
        return book(owner,id,false);
    }

    @PostMapping("/writer/books/{id}/unpublish")
    @Transactional
    Book unpublishBook(@AuthenticationPrincipal UUID owner,@PathVariable UUID id) {
        book(owner,id,true);
        jdbc.update("update books set status='draft',published_at=null,updated_at=now() where id=?",id);
        return book(owner,id,false);
    }

    @PostMapping("/writer/books/{id}/chapters")
    @Transactional
    @ResponseStatus(HttpStatus.CREATED)
    Chapter createChapter(@AuthenticationPrincipal UUID owner,@PathVariable UUID id,@Valid @RequestBody ChapterInput input) {
        book(owner,id,true);
        int ordinal=jdbc.queryForObject("select coalesce(max(ordinal),0)+1 from chapters where book_id=?",Integer.class,id);
        if (ordinal>1000) throw error(HttpStatus.CONFLICT,"Chapter limit reached");
        UUID chapter=UUID.randomUUID();
        jdbc.update("insert into chapters(id,book_id,ordinal,draft_revision) values (?,?,?,1)",chapter,id,ordinal);
        insertRevision(chapter,1,input.title(),input.body());
        touch(id);
        return revision(chapter,1);
    }

    @GetMapping("/writer/books/{id}/chapters")
    List<ChapterSummary> chapters(@AuthenticationPrincipal UUID owner,@PathVariable UUID id) {
        book(owner,id,false);
        return jdbc.query("""
            select c.id,c.ordinal,r.title,c.draft_revision,c.published_revision
            from chapters c join chapter_revisions r on r.chapter_id=c.id and r.revision=c.draft_revision
            where c.book_id=? order by c.ordinal
            """,(rs,n)->new ChapterSummary(rs.getObject(1,UUID.class),rs.getInt(2),rs.getString(3),
                rs.getInt(4),rs.getObject(5,Integer.class)),id);
    }

    @GetMapping("/writer/books/{id}/chapters/{chapter}/draft")
    Chapter draft(@AuthenticationPrincipal UUID owner,@PathVariable UUID id,@PathVariable UUID chapter) {
        book(owner,id,false);
        return revision(chapter,chapterRevision(id,chapter));
    }

    @PutMapping("/writer/books/{id}/chapters/{chapter}/draft")
    @Transactional
    Chapter save(@AuthenticationPrincipal UUID owner,@PathVariable UUID id,@PathVariable UUID chapter,
                 @Valid @RequestBody SaveInput input) {
        book(owner,id,true);
        int current=chapterRevision(id,chapter);
        if (current!=input.expectedRevision()) throw error(HttpStatus.CONFLICT,"Draft changed; reload before saving");
        if(Boolean.TRUE.equals(jdbc.queryForObject("select rich_document is not null from chapter_revisions where chapter_id=? and revision=?",Boolean.class,chapter,current)))
            throw error(HttpStatus.CONFLICT,"Use rich-draft endpoint to preserve formatting");
        Chapter old=revision(chapter,current);
        if (old.title().equals(input.title().strip()) && old.body().equals(input.body())) return old;
        int next=current+1;
        insertRevision(chapter,next,input.title(),input.body());
        jdbc.update("update chapters set draft_revision=? where id=?",next,chapter);
        touch(id);
        return revision(chapter,next);
    }

    @GetMapping("/writer/books/{id}/chapters/{chapter}/revisions")
    List<Revision> history(@AuthenticationPrincipal UUID owner,@PathVariable UUID id,@PathVariable UUID chapter,
        @RequestParam(required=false) @Min(1) Integer before,@RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        book(owner,id,false);
        chapterRevision(id,chapter);
        String sql="select revision,title,saved_at from chapter_revisions where chapter_id=?";
        org.springframework.jdbc.core.RowMapper<Revision> mapper=(rs,n)->new Revision(rs.getInt(1),rs.getString(2),rs.getObject(3,OffsetDateTime.class));
        return before==null ? jdbc.query(sql+" order by revision desc limit ?",mapper,chapter,limit) :
            jdbc.query(sql+" and revision<? order by revision desc limit ?",mapper,chapter,before,limit);
    }

    @GetMapping("/writer/books/{id}/chapters/{chapter}/revisions/{number}")
    Chapter historicRevision(@AuthenticationPrincipal UUID owner,@PathVariable UUID id,@PathVariable UUID chapter,
                             @PathVariable @Min(1) int number) {
        book(owner,id,false);
        chapterRevision(id,chapter);
        return revision(chapter,number);
    }

    @PostMapping("/writer/books/{id}/chapters/{chapter}/publish")
    @Transactional
    Chapter publishChapter(@AuthenticationPrincipal UUID owner,@PathVariable UUID id,@PathVariable UUID chapter,
                           @Valid @RequestBody PublishInput input) {
        book(owner,id,true);
        int current=chapterRevision(id,chapter);
        if (current!=input.expectedRevision()) throw error(HttpStatus.CONFLICT,"Draft changed; reload before publishing");
        Chapter snapshot=revision(chapter,current);
        if (snapshot.body().isBlank()) throw error(HttpStatus.CONFLICT,"Cannot publish an empty chapter");
        jdbc.update("update chapters set published_revision=? where id=?",current,chapter);
        touch(id);
        return snapshot;
    }

    @GetMapping("/reader/books")
    List<PublicBook> catalog(@RequestParam(required=false) UUID after,
        @RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        String sql=publicSql();
        return after==null ? jdbc.query(sql+" order by b.id limit ?",PublishingController::mapPublicBook,limit) :
            jdbc.query(sql+" and b.id>? order by b.id limit ?",PublishingController::mapPublicBook,after,limit);
    }

    @GetMapping("/reader/books/{id}")
    PublicBook publicBook(@PathVariable UUID id) {
        return one(jdbc.query(publicSql()+" and b.id=?",PublishingController::mapPublicBook,id));
    }

    @GetMapping("/reader/books/{id}/chapters")
    List<PublicChapter> publicChapters(@PathVariable UUID id) {
        publicBook(id);
        return jdbc.query("""
            select c.id,c.ordinal,r.title from chapters c join books b on b.id=c.book_id
            join chapter_revisions r on r.chapter_id=c.id and r.revision=c.published_revision
            where b.id=? and b.status='published' order by c.ordinal
            """,(rs,n)-> new PublicChapter(rs.getObject(1,UUID.class),rs.getInt(2),rs.getString(3)),id);
    }

    @GetMapping("/reader/books/{id}/chapters/{chapter}")
    Chapter read(@PathVariable UUID id,@PathVariable UUID chapter) {
        return one(jdbc.query("""
            select c.id,c.ordinal,r.revision,r.title,r.body,r.saved_at
            from chapters c join books b on b.id=c.book_id
            join chapter_revisions r on r.chapter_id=c.id and r.revision=c.published_revision
            where b.id=? and c.id=? and b.status='published'
            """,PublishingController::mapChapter,id,chapter));
    }

    private Book book(UUID owner,UUID id,boolean lock) {
        return one(jdbc.query("select * from books where author_id=? and id=?"+(lock?" for update":""),
            PublishingController::mapBook,owner,id));
    }
    private int chapterRevision(UUID book,UUID chapter) {
        return one(jdbc.query("select draft_revision from chapters where book_id=? and id=?",
            (rs,n)->rs.getInt(1),book,chapter));
    }
    private Chapter revision(UUID chapter,int number) {
        return one(jdbc.query("""
            select c.id,c.ordinal,r.revision,r.title,r.body,r.saved_at from chapters c
            join chapter_revisions r on r.chapter_id=c.id where c.id=? and r.revision=?
            """,PublishingController::mapChapter,chapter,number));
    }
    private void insertRevision(UUID chapter,int revision,String title,String body) {
        jdbc.update("insert into chapter_revisions(chapter_id,revision,title,body) values (?,?,?,?)",
            chapter,revision,title.strip(),body);
    }
    private void touch(UUID id) { jdbc.update("update books set updated_at=now() where id=?",id); }
    private static String publicSql() {
        return """
            select b.id,b.title,b.description,b.language,p.handle,p.display_name,b.published_at
            from books b join role_profiles p on p.account_id=b.author_id and p.role='writer'
            where b.status='published'
            """;
    }
    private static Book mapBook(java.sql.ResultSet rs,int n) throws java.sql.SQLException {
        return new Book(rs.getObject("id",UUID.class),rs.getString("title"),rs.getString("description"),
            rs.getString("language"),rs.getString("status"),rs.getObject("updated_at",OffsetDateTime.class),
            rs.getObject("published_at",OffsetDateTime.class));
    }
    private static PublicBook mapPublicBook(java.sql.ResultSet rs,int n) throws java.sql.SQLException {
        return new PublicBook(rs.getObject(1,UUID.class),rs.getString(2),rs.getString(3),rs.getString(4),
            rs.getString(5),rs.getString(6),rs.getObject(7,OffsetDateTime.class));
    }
    private static Chapter mapChapter(java.sql.ResultSet rs,int n) throws java.sql.SQLException {
        return new Chapter(rs.getObject(1,UUID.class),rs.getInt(2),rs.getInt(3),rs.getString(4),rs.getString(5),
            rs.getObject(6,OffsetDateTime.class));
    }
    private static <T> T one(List<T> rows) {
        if(rows.isEmpty()) throw error(HttpStatus.NOT_FOUND,"Not found");
        return rows.getFirst();
    }
    private static ResponseStatusException error(HttpStatus status,String reason) {
        return new ResponseStatusException(status,reason);
    }
}
