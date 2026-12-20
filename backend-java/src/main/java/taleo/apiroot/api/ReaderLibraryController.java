package taleo.apiroot.api;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/reader")
class ReaderLibraryController {
    private final int offlineLimit;
    private final JdbcTemplate jdbc;
    ReaderLibraryController(JdbcTemplate jdbc,
        @org.springframework.beans.factory.annotation.Value("${taleo.reader.offline-limit:3}") int offlineLimit) {
        if(offlineLimit<1 || offlineLimit>100) throw new IllegalArgumentException("Offline limit must be 1–100");
        this.jdbc=jdbc;
        this.offlineLimit=offlineLimit;
    }

    record SavedBook(UUID bookId,String title,boolean available,OffsetDateTime addedAt) {}
    record ListInput(@NotBlank @Size(max=80) String name) {}
    record ReadingList(UUID id,String name,OffsetDateTime createdAt) {}
    record ProgressInput(@NotNull UUID chapterId,@NotNull @Min(1) Integer chapterRevision,
        @NotNull @Min(0) Integer position,@NotNull @Min(0) Long expectedVersion) {}
    record Progress(UUID bookId,UUID chapterId,int chapterRevision,int position,long version,OffsetDateTime updatedAt) {}
    record AnnotationInput(@NotNull UUID chapterId,@NotNull @Min(1) Integer chapterRevision,
        @NotBlank @Pattern(regexp="bookmark|highlight|note|quote|vocabulary") String kind,
        @NotNull @Min(0) Integer startOffset,@NotNull @Min(0) Integer endOffset,
        @NotNull @Size(max=2000) String note,@Pattern(regexp="#[0-9A-Fa-f]{6}") String color) {}
    record AnnotationEdit(@NotNull @Size(max=2000) String note,@NotNull @Min(1) Long expectedVersion) {}
    record Annotation(UUID id,UUID bookId,UUID chapterId,int chapterRevision,String kind,
        int startOffset,int endOffset,String note,OffsetDateTime createdAt,String color,long version) {}
    record CollectionItem(UUID id,UUID bookId,UUID chapterId,int chapterRevision,String kind,int startOffset,int endOffset,
        String note,OffsetDateTime createdAt,String color,long version,String bookTitle,String chapterTitle,String excerpt,boolean available,boolean currentRevision) {}
    record HistoryItem(UUID bookId,UUID chapterId,int chapterRevision,int position,long version,OffsetDateTime updatedAt,
        String bookTitle,String chapterTitle,boolean available,boolean currentRevision) {}
    record OfflineQueue(int limit,List<SavedBook> books) {}

    @GetMapping("/library")
    List<SavedBook> library(@AuthenticationPrincipal UUID owner,@RequestParam(required=false) UUID after,
                            @RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        return savedBooks("reader_library","account_id",owner,after,limit);
    }

    @PutMapping("/library/{book}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void add(@AuthenticationPrincipal UUID owner,@PathVariable UUID book) {
        availableBook(book);
        jdbc.update("insert into reader_library(account_id,book_id) values (?,?) on conflict do nothing",owner,book);
    }

    @DeleteMapping("/library/{book}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void remove(@AuthenticationPrincipal UUID owner,@PathVariable UUID book) {
        jdbc.update("delete from reader_library where account_id=? and book_id=?",owner,book);
    }

    @GetMapping("/lists")
    List<ReadingList> lists(@AuthenticationPrincipal UUID owner,@RequestParam(required=false) UUID after,
                            @RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        String sql="select id,name,created_at from reading_lists where account_id=?";
        return after==null ? jdbc.query(sql+" order by id limit ?",ReaderLibraryController::mapList,owner,limit) :
            jdbc.query(sql+" and id>? order by id limit ?",ReaderLibraryController::mapList,owner,after,limit);
    }

    @PostMapping("/lists")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    ReadingList createList(@AuthenticationPrincipal UUID owner,@Valid @RequestBody ListInput input) {
        lockAccount(owner);
        if(jdbc.queryForObject("select count(*) from reading_lists where account_id=?",Long.class,owner)>=50)
            throw error(HttpStatus.CONFLICT,"Reading list limit reached");
        UUID id=UUID.randomUUID();
        try {
            jdbc.update("insert into reading_lists(id,account_id,name) values (?,?,?)",id,owner,input.name().strip());
        } catch(DuplicateKeyException e) {throw error(HttpStatus.CONFLICT,"List name already exists");}
        return ownedList(owner,id,false);
    }

    @PutMapping("/lists/{id}")
    @Transactional
    ReadingList renameList(@AuthenticationPrincipal UUID owner,@PathVariable UUID id,@Valid @RequestBody ListInput input) {
        ownedList(owner,id,true);
        try {
            jdbc.update("update reading_lists set name=? where id=?",input.name().strip(),id);
        } catch(DuplicateKeyException e) {throw error(HttpStatus.CONFLICT,"List name already exists");}
        return ownedList(owner,id,false);
    }

    @DeleteMapping("/lists/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteList(@AuthenticationPrincipal UUID owner,@PathVariable UUID id) {
        jdbc.update("delete from reading_lists where account_id=? and id=?",owner,id);
    }

    @GetMapping("/lists/{id}/books")
    @Transactional(readOnly=true)
    List<SavedBook> listBooks(@AuthenticationPrincipal UUID owner,@PathVariable UUID id,
        @RequestParam(required=false) UUID after,@RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        ownedList(owner,id,false);
        return savedBooks("reading_list_books","list_id",id,after,limit);
    }

    @PutMapping("/lists/{id}/books/{book}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void addToList(@AuthenticationPrincipal UUID owner,@PathVariable UUID id,@PathVariable UUID book) {
        ownedList(owner,id,true);
        availableBook(book);
        jdbc.update("insert into reading_list_books(list_id,book_id) values (?,?) on conflict do nothing",id,book);
    }

    @DeleteMapping("/lists/{id}/books/{book}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void removeFromList(@AuthenticationPrincipal UUID owner,@PathVariable UUID id,@PathVariable UUID book) {
        ownedList(owner,id,true);
        jdbc.update("delete from reading_list_books where list_id=? and book_id=?",id,book);
    }

    @GetMapping("/progress/{book}")
    Progress progress(@AuthenticationPrincipal UUID owner,@PathVariable UUID book) {
        return one(jdbc.query("select * from reading_progress where account_id=? and book_id=?",
            ReaderLibraryController::mapProgress,owner,book));
    }

    @PutMapping("/progress/{book}")
    @Transactional
    Progress saveProgress(@AuthenticationPrincipal UUID owner,@PathVariable UUID book,@Valid @RequestBody ProgressInput input) {
        int length=publishedLength(book,input.chapterId(),input.chapterRevision());
        if(input.position()>length) throw error(HttpStatus.BAD_REQUEST,"Position exceeds chapter length");
        int changed;
        if(input.expectedVersion()==0) {
            changed=jdbc.update("""
                insert into reading_progress(account_id,book_id,chapter_id,chapter_revision,position,version)
                values (?,?,?,?,?,1) on conflict do nothing
                """,owner,book,input.chapterId(),input.chapterRevision(),input.position());
        } else {
            changed=jdbc.update("""
                update reading_progress set chapter_id=?,chapter_revision=?,position=?,version=version+1,updated_at=now()
                where account_id=? and book_id=? and version=?
                """,input.chapterId(),input.chapterRevision(),input.position(),owner,book,input.expectedVersion());
        }
        if(changed==0) throw error(HttpStatus.CONFLICT,"Progress changed; reload before syncing");
        if(input.position()==length)jdbc.update("insert into reader_chapter_completions(account_id,chapter_id,revision) values (?,?,?) on conflict do nothing",owner,input.chapterId(),input.chapterRevision());
        return progress(owner,book);
    }

    @GetMapping("/history")
    List<Progress> history(@AuthenticationPrincipal UUID owner,
        @RequestParam(required=false) OffsetDateTime before,@RequestParam(required=false) UUID beforeBook,
        @RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        if((before==null)!=(beforeBook==null)) throw error(HttpStatus.BAD_REQUEST,"Provide both history cursor fields");
        String sql="select * from reading_progress where account_id=?";
        return before==null ? jdbc.query(sql+" order by updated_at desc,book_id desc limit ?",ReaderLibraryController::mapProgress,owner,limit):
            jdbc.query(sql+" and (updated_at,book_id)<(?,?) order by updated_at desc,book_id desc limit ?",
                ReaderLibraryController::mapProgress,owner,before,beforeBook,limit);
    }

    @DeleteMapping("/history/{book}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void clearBookHistory(@AuthenticationPrincipal UUID owner,@PathVariable UUID book) {
        jdbc.update("delete from reader_chapter_completions where account_id=? and chapter_id in (select id from chapters where book_id=?)",owner,book);
        jdbc.update("delete from reading_progress where account_id=? and book_id=?",owner,book);
    }

    @DeleteMapping("/history")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void clearHistory(@AuthenticationPrincipal UUID owner) {
        jdbc.update("delete from reader_chapter_completions where account_id=?",owner);
        jdbc.update("delete from reading_progress where account_id=?",owner);
    }

    @PostMapping("/books/{book}/annotations")
    @Transactional
    @ResponseStatus(HttpStatus.CREATED)
    Annotation annotate(@AuthenticationPrincipal UUID owner,@PathVariable UUID book,@Valid @RequestBody AnnotationInput input,
        @RequestParam(defaultValue="false") boolean preserveExisting) {
        lockAccount(owner);
        int length=publishedLength(book,input.chapterId(),input.chapterRevision());
        if(input.startOffset()>input.endOffset() || input.endOffset()>length || input.endOffset()-input.startOffset()>4000 ||
           (input.kind().equals("bookmark") && !input.startOffset().equals(input.endOffset())) ||
           (!input.kind().equals("bookmark") && input.startOffset().equals(input.endOffset())) ||
           (List.of("note","vocabulary").contains(input.kind())&&input.note().isBlank()) ||
           (input.color()!=null&&!input.kind().equals("highlight")))
            throw error(HttpStatus.BAD_REQUEST,"Invalid annotation range or details");
        // Idempotent retries; a highlight can change color without creating another range.
        var existing=jdbc.query("""
            select * from reading_annotations where account_id=? and book_id=? and chapter_id=? and chapter_revision=?
              and kind=? and start_offset=? and end_offset=? and (kind in ('bookmark','highlight') or note=?)
            order by created_at,id limit 1
            """,ReaderLibraryController::mapAnnotation,owner,book,input.chapterId(),input.chapterRevision(),input.kind(),input.startOffset(),input.endOffset(),input.note());
        if(!existing.isEmpty()){
            Annotation same=existing.getFirst();
            if(input.kind().equals("highlight")&&input.color()!=null&&!input.color().equals(same.color())){
                if(preserveExisting)throw error(HttpStatus.CONFLICT,"Highlight already has a different color; keep the server version or recolor online");
                jdbc.update("update reading_annotations set color=?,version=version+1 where id=?",input.color(),same.id());
                return one(jdbc.query("select * from reading_annotations where id=?",ReaderLibraryController::mapAnnotation,same.id()));
            }
            return same;
        }
        if(jdbc.queryForObject("select count(*) from reading_annotations where account_id=? and book_id=? and chapter_id=? and chapter_revision=?",Long.class,
            owner,book,input.chapterId(),input.chapterRevision())>=1000)throw error(HttpStatus.CONFLICT,"Chapter annotation limit reached");
        UUID id=UUID.randomUUID();
        jdbc.update("""
            insert into reading_annotations(id,account_id,book_id,chapter_id,chapter_revision,kind,start_offset,end_offset,note,color)
            values (?,?,?,?,?,?,?,?,?,?)
            """,id,owner,book,input.chapterId(),input.chapterRevision(),input.kind(),input.startOffset(),input.endOffset(),input.note(),input.color());
        return one(jdbc.query("select * from reading_annotations where id=?",ReaderLibraryController::mapAnnotation,id));
    }

    @GetMapping("/books/{book}/annotations")
    List<Annotation> annotations(@AuthenticationPrincipal UUID owner,@PathVariable UUID book,
        @RequestParam(required=false) UUID chapterId,@RequestParam(required=false) @Min(1) Integer revision,
        @RequestParam(required=false) UUID after,@RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        if((chapterId==null)!=(revision==null))throw error(HttpStatus.BAD_REQUEST,"Provide both chapter and revision");
        String sql="select * from reading_annotations where account_id=? and book_id=?";
        var args=new java.util.ArrayList<Object>(List.of(owner,book));
        if(chapterId!=null){sql+=" and chapter_id=? and chapter_revision=?";args.add(chapterId);args.add(revision);}
        if(after!=null){sql+=" and id>?";args.add(after);}
        args.add(limit);
        return jdbc.query(sql+" order by id limit ?",ReaderLibraryController::mapAnnotation,args.toArray());
    }

    @GetMapping("/annotations")
    List<CollectionItem> collection(@AuthenticationPrincipal UUID owner,
        @RequestParam(required=false) @Pattern(regexp="bookmark|highlight|note|quote|vocabulary") String kind,
        @RequestParam(required=false) OffsetDateTime before,@RequestParam(required=false) UUID beforeId,
        @RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        if((before==null)!=(beforeId==null))throw error(HttpStatus.BAD_REQUEST,"Provide both cursor fields");
        // No arbitrary chapter content: only the owner's saved range, bounded to 4000 code points.
        String sql="""
            select n.*,case when b.status='published' and ac.status='active' then b.title end as book_title,
                case when b.status='published' and ac.status='active' and c.published_revision is not null then r.title end as chapter_title,
                case when b.status='published' and ac.status='active' and c.published_revision is not null and n.kind<>'bookmark'
                    then substring(r.body from n.start_offset+1 for least(n.end_offset-n.start_offset,4000)) end as excerpt,
                (b.status='published' and ac.status='active' and c.published_revision is not null) as available,
                coalesce(c.published_revision=n.chapter_revision,false) as current_revision
            from reading_annotations n join books b on b.id=n.book_id join accounts ac on ac.id=b.author_id
            join chapters c on c.id=n.chapter_id join chapter_revisions r on r.chapter_id=n.chapter_id and r.revision=n.chapter_revision
            where n.account_id=?
            """;
        var args=new java.util.ArrayList<Object>();args.add(owner);
        if(kind!=null){sql+=" and n.kind=?";args.add(kind);}
        if(before!=null){sql+=" and (n.created_at,n.id)<(?,?)";args.add(before);args.add(beforeId);}
        args.add(limit);
        return jdbc.query(sql+" order by n.created_at desc,n.id desc limit ?",(rs,n)->new CollectionItem(
            rs.getObject("id",UUID.class),rs.getObject("book_id",UUID.class),rs.getObject("chapter_id",UUID.class),
            rs.getInt("chapter_revision"),rs.getString("kind"),rs.getInt("start_offset"),rs.getInt("end_offset"),rs.getString("note"),
            rs.getObject("created_at",OffsetDateTime.class),rs.getString("color"),rs.getLong("version"),rs.getString("book_title"),
            rs.getString("chapter_title"),rs.getString("excerpt"),rs.getBoolean("available"),rs.getBoolean("current_revision")),args.toArray());
    }

    @PutMapping("/annotations/{id}")
    @Transactional
    Annotation editAnnotation(@AuthenticationPrincipal UUID owner,@PathVariable UUID id,@Valid @RequestBody AnnotationEdit input){
        Annotation annotation=one(jdbc.query("select * from reading_annotations where account_id=? and id=? for update",ReaderLibraryController::mapAnnotation,owner,id));
        if(annotation.version()!=input.expectedVersion())throw error(HttpStatus.CONFLICT,"Annotation changed; refresh before editing");
        if(List.of("note","vocabulary").contains(annotation.kind())&&input.note().isBlank())throw error(HttpStatus.BAD_REQUEST,"Note cannot be empty");
        jdbc.update("update reading_annotations set note=?,version=version+1 where account_id=? and id=?",input.note(),owner,id);
        return one(jdbc.query("select * from reading_annotations where account_id=? and id=?",ReaderLibraryController::mapAnnotation,owner,id));
    }

    @GetMapping("/history/details")
    List<HistoryItem> historyDetails(@AuthenticationPrincipal UUID owner,@RequestParam(required=false) OffsetDateTime before,
        @RequestParam(required=false) UUID beforeBook,@RequestParam(defaultValue="30") @Min(1) @Max(100) int limit){
        if((before==null)!=(beforeBook==null))throw error(HttpStatus.BAD_REQUEST,"Provide both history cursor fields");
        String sql="""
            select p.*,case when b.status='published' and a.status='active' then b.title end as book_title,
                case when b.status='published' and a.status='active' and c.published_revision is not null then r.title end as chapter_title,
                (b.status='published' and a.status='active' and c.published_revision is not null) as available,
                coalesce(c.published_revision=p.chapter_revision,false) as current_revision
            from reading_progress p join books b on b.id=p.book_id join accounts a on a.id=b.author_id
            join chapters c on c.id=p.chapter_id join chapter_revisions r on r.chapter_id=p.chapter_id and r.revision=p.chapter_revision
            where p.account_id=?
            """;
        var mapper=(org.springframework.jdbc.core.RowMapper<HistoryItem>)(rs,n)->new HistoryItem(rs.getObject("book_id",UUID.class),
            rs.getObject("chapter_id",UUID.class),rs.getInt("chapter_revision"),rs.getInt("position"),rs.getLong("version"),
            rs.getObject("updated_at",OffsetDateTime.class),rs.getString("book_title"),rs.getString("chapter_title"),rs.getBoolean("available"),rs.getBoolean("current_revision"));
        return before==null?jdbc.query(sql+" order by p.updated_at desc,p.book_id desc limit ?",mapper,owner,limit):
            jdbc.query(sql+" and (p.updated_at,p.book_id)<(?,?) order by p.updated_at desc,p.book_id desc limit ?",mapper,owner,before,beforeBook,limit);
    }

    @DeleteMapping("/annotations/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void deleteAnnotation(@AuthenticationPrincipal UUID owner,@PathVariable UUID id,
        @RequestParam(required=false) @Min(1) Long expectedVersion) {
        if(expectedVersion==null){jdbc.update("delete from reading_annotations where account_id=? and id=?",owner,id);return;}
        var rows=jdbc.query("select * from reading_annotations where account_id=? and id=? for update",ReaderLibraryController::mapAnnotation,owner,id);
        if(rows.isEmpty())return; // Idempotent retry after successful removal.
        if(rows.getFirst().version()!=expectedVersion)throw error(HttpStatus.CONFLICT,"Annotation changed; refresh before removing");
        jdbc.update("delete from reading_annotations where account_id=? and id=?",owner,id);
    }

    @GetMapping("/offline")
    OfflineQueue offline(@AuthenticationPrincipal UUID owner) {
        var books=jdbc.query("""
            select b.id,case when b.status='published' then b.title else null end,b.status='published',o.queued_at
            from offline_books o join books b on b.id=o.book_id where o.account_id=? order by o.queued_at desc,b.id
            """,ReaderLibraryController::mapSavedBook,owner);
        return new OfflineQueue(offlineLimit,books);
    }

    @PutMapping("/offline/{book}")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void queueOffline(@AuthenticationPrincipal UUID owner,@PathVariable UUID book) {
        lockAccount(owner);
        availableBook(book);
        if(Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from offline_books where account_id=? and book_id=?)",Boolean.class,owner,book))) return;
        if(jdbc.queryForObject("select count(*) from offline_books where account_id=?",Long.class,owner)>=offlineLimit)
            throw error(HttpStatus.CONFLICT,"Offline book limit reached");
        jdbc.update("insert into offline_books(account_id,book_id) values (?,?)",owner,book);
    }

    @DeleteMapping("/offline/{book}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void removeOffline(@AuthenticationPrincipal UUID owner,@PathVariable UUID book) {
        jdbc.update("delete from offline_books where account_id=? and book_id=?",owner,book);
    }

    private List<SavedBook> savedBooks(String table,String ownerColumn,UUID owner,UUID after,int limit) {
        // Table and column are fixed internal constants, never request inputs.
        String sql="select b.id,case when b.status='published' then b.title else null end,b.status='published',s.added_at from "+
            table+" s join books b on b.id=s.book_id where s."+ownerColumn+"=?";
        return after==null ? jdbc.query(sql+" order by b.id limit ?",ReaderLibraryController::mapSavedBook,owner,limit):
            jdbc.query(sql+" and b.id>? order by b.id limit ?",ReaderLibraryController::mapSavedBook,owner,after,limit);
    }

    private void lockAccount(UUID owner) {
        one(jdbc.query("select id from accounts where id=? for update",(rs,n)->rs.getObject(1,UUID.class),owner));
    }
    private void availableBook(UUID book) {
        one(jdbc.query("select id from books where id=? and status='published' for share",(rs,n)->rs.getObject(1,UUID.class),book));
    }
    private int publishedLength(UUID book,UUID chapter,int revision) {
        availableBook(book);
        return one(jdbc.query("""
            select char_length(r.body) from chapters c join chapter_revisions r
            on r.chapter_id=c.id and r.revision=c.published_revision
            where c.book_id=? and c.id=? and r.revision=?
            """,(rs,n)->rs.getInt(1),book,chapter,revision));
    }
    private ReadingList ownedList(UUID owner,UUID id,boolean lock) {
        return one(jdbc.query("select id,name,created_at from reading_lists where account_id=? and id=?"+(lock?" for update":""),
            ReaderLibraryController::mapList,owner,id));
    }
    private static SavedBook mapSavedBook(java.sql.ResultSet rs,int n) throws java.sql.SQLException {
        return new SavedBook(rs.getObject(1,UUID.class),rs.getString(2),rs.getBoolean(3),rs.getObject(4,OffsetDateTime.class));
    }
    private static ReadingList mapList(java.sql.ResultSet rs,int n) throws java.sql.SQLException {
        return new ReadingList(rs.getObject(1,UUID.class),rs.getString(2),rs.getObject(3,OffsetDateTime.class));
    }
    private static Progress mapProgress(java.sql.ResultSet rs,int n) throws java.sql.SQLException {
        return new Progress(rs.getObject("book_id",UUID.class),rs.getObject("chapter_id",UUID.class),
            rs.getInt("chapter_revision"),rs.getInt("position"),rs.getLong("version"),rs.getObject("updated_at",OffsetDateTime.class));
    }
    private static Annotation mapAnnotation(java.sql.ResultSet rs,int n) throws java.sql.SQLException {
        return new Annotation(rs.getObject("id",UUID.class),rs.getObject("book_id",UUID.class),rs.getObject("chapter_id",UUID.class),
            rs.getInt("chapter_revision"),rs.getString("kind"),rs.getInt("start_offset"),rs.getInt("end_offset"),
            rs.getString("note"),rs.getObject("created_at",OffsetDateTime.class),rs.getString("color"),rs.getLong("version"));
    }
    private static <T> T one(List<T> rows) {
        if(rows.isEmpty()) throw error(HttpStatus.NOT_FOUND,"Not found");
        return rows.getFirst();
    }
    private static ResponseStatusException error(HttpStatus status,String reason) {return new ResponseStatusException(status,reason);}
}
