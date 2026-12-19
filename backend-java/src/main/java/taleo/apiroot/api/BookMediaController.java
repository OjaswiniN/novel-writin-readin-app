package taleo.apiroot.api;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1")
class BookMediaController {
    private static final int MAX_BYTES=2*1024*1024;
    private static final int MAX_ASSETS=40;
    private final JdbcTemplate jdbc;
    BookMediaController(JdbcTemplate jdbc){this.jdbc=jdbc;}
    record Media(UUID id,String mimeType,int width,int height,int size,OffsetDateTime createdAt) {}
    record ImageType(String mime,int width,int height) {}
    record Asset(String mime,byte[] bytes) {}
    record Cover(@NotNull UUID mediaId) {}

    @PostMapping(value="/writer/books/{book}/media",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    Media upload(@AuthenticationPrincipal UUID account,@PathVariable UUID book,@RequestParam("file") MultipartFile file) {
        ownBook(account,book,true);
        if(file.isEmpty()||file.getSize()>MAX_BYTES)throw error(HttpStatus.PAYLOAD_TOO_LARGE,"Image must be 1 byte to 2 MiB");
        if(jdbc.queryForObject("select count(*) from book_media where book_id=?",Long.class,book)>=MAX_ASSETS)
            throw error(HttpStatus.CONFLICT,"Book image limit reached");
        byte[] data;
        try{data=file.getBytes();}catch(IOException e){throw error(HttpStatus.BAD_REQUEST,"Cannot read image");}
        if(data.length==0||data.length>MAX_BYTES)throw error(HttpStatus.PAYLOAD_TOO_LARGE,"Image must be 1 byte to 2 MiB");
        ImageType type=inspect(data);
        UUID id=UUID.randomUUID();
        jdbc.update("insert into book_media(id,book_id,mime_type,bytes,width,height) values (?,?,?,?,?,?)",
            id,book,type.mime(),data,type.width(),type.height());
        return one(jdbc.query(metaSql()+" where book_id=? and id=?",BookMediaController::mapMeta,book,id));
    }

    @GetMapping("/writer/books/{book}/media")
    List<Media> list(@AuthenticationPrincipal UUID account,@PathVariable UUID book) {
        ownBook(account,book,false);
        return jdbc.query(metaSql()+" where book_id=? order by created_at,id",BookMediaController::mapMeta,book);
    }

    @GetMapping("/writer/books/{book}/media/{id}")
    ResponseEntity<byte[]> ownImage(@AuthenticationPrincipal UUID account,@PathVariable UUID book,@PathVariable UUID id) {
        ownBook(account,book,false);return response(asset(book,id));
    }

    @DeleteMapping("/writer/books/{book}/media/{id}")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@AuthenticationPrincipal UUID account,@PathVariable UUID book,@PathVariable UUID id) {
        ownBook(account,book,true);
        if(Boolean.TRUE.equals(jdbc.queryForObject("""
            select exists(select 1 from chapter_revision_media where book_id=? and media_id=?)
            or exists(select 1 from book_covers where book_id=? and media_id=?)
            """,Boolean.class,book,id,book,id)))throw error(HttpStatus.CONFLICT,"Image is used in a revision or cover");
        jdbc.update("delete from book_media where book_id=? and id=?",book,id);
    }

    @PutMapping("/writer/books/{book}/cover")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void setCover(@AuthenticationPrincipal UUID account,@PathVariable UUID book,@Valid @RequestBody Cover input) {
        draftBook(account,book);
        one(jdbc.query("select id from book_media where book_id=? and id=?",(rs,n)->rs.getObject(1,UUID.class),book,input.mediaId()));
        jdbc.update("insert into book_covers(book_id,media_id) values (?,?) on conflict(book_id) do update set media_id=excluded.media_id",book,input.mediaId());
    }
    @DeleteMapping("/writer/books/{book}/cover")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void removeCover(@AuthenticationPrincipal UUID account,@PathVariable UUID book) {
        draftBook(account,book);jdbc.update("delete from book_covers where book_id=?",book);
    }
    @GetMapping("/writer/books/{book}/cover")
    ResponseEntity<byte[]> writerCover(@AuthenticationPrincipal UUID account,@PathVariable UUID book) {
        ownBook(account,book,false);
        return response(one(jdbc.query("""
            select m.mime_type,m.bytes from book_covers c join book_media m on m.book_id=c.book_id and m.id=c.media_id where c.book_id=?
            """,BookMediaController::mapAsset,book)));
    }
    @GetMapping("/reader/books/{book}/cover")
    ResponseEntity<byte[]> readerCover(@PathVariable UUID book) {
        return response(one(jdbc.query("""
            select m.mime_type,m.bytes from book_covers c join book_media m on m.book_id=c.book_id and m.id=c.media_id
            join books b on b.id=c.book_id where b.id=? and b.status='published'
            """,BookMediaController::mapAsset,book)));
    }

    @GetMapping("/reader/books/{book}/chapters/{chapter}/media/{id}")
    ResponseEntity<byte[]> publishedImage(@PathVariable UUID book,@PathVariable UUID chapter,@PathVariable UUID id) {
        // The live snapshot must reference the media: an unpublished upload cannot be fetched by guessing its UUID.
        return response(one(jdbc.query("""
            select m.mime_type,m.bytes from book_media m
            join chapter_revision_media r on r.book_id=m.book_id and r.media_id=m.id
            join chapters c on c.id=r.chapter_id and c.book_id=r.book_id and c.published_revision=r.revision
            join books b on b.id=c.book_id
            where b.id=? and c.id=? and m.id=? and b.status='published'
            """,BookMediaController::mapAsset,book,chapter,id)));
    }

    private static ImageType inspect(byte[] bytes) {
        try(var in=new MemoryCacheImageInputStream(new ByteArrayInputStream(bytes))) {
            var readers=ImageIO.getImageReaders(in);
            if(!readers.hasNext())throw error(HttpStatus.UNSUPPORTED_MEDIA_TYPE,"PNG, JPEG or GIF required");
            var reader=readers.next();
            try {
                reader.setInput(in,true,true);
                String mime=switch(reader.getFormatName().toLowerCase(Locale.ROOT)) {
                    case "png" -> "image/png";
                    case "jpeg","jpg" -> "image/jpeg";
                    case "gif" -> "image/gif";
                    default -> throw error(HttpStatus.UNSUPPORTED_MEDIA_TYPE,"PNG, JPEG or GIF required");
                };
                int w=reader.getWidth(0),h=reader.getHeight(0);
                if(w<1||h<1||w>4096||h>4096||(long)w*h>8000000)
                    throw error(HttpStatus.BAD_REQUEST,"Image dimensions exceed limit");
                return new ImageType(mime,w,h);
            }finally{reader.dispose();}
        }catch(IOException|IllegalArgumentException e){throw error(HttpStatus.BAD_REQUEST,"Invalid image");}
    }

    private Asset asset(UUID book,UUID id) {
        return one(jdbc.query("select mime_type,bytes from book_media where book_id=? and id=?",BookMediaController::mapAsset,book,id));
    }
    private static ResponseEntity<byte[]> response(Asset asset){
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(asset.mime())).contentLength(asset.bytes().length)
            .cacheControl(CacheControl.noStore()).header("X-Content-Type-Options","nosniff").body(asset.bytes());
    }
    private void draftBook(UUID account,UUID book) {
        if(ownBook(account,book,true).equals("published"))throw error(HttpStatus.CONFLICT,"Unpublish before editing cover");
    }
    private String ownBook(UUID account,UUID book,boolean lock) {
        return one(jdbc.query("select status from books where id=? and author_id=?"+(lock?" for update":""),(rs,n)->rs.getString(1),book,account));
    }
    private static String metaSql(){return "select id,mime_type,width,height,octet_length(bytes),created_at from book_media";}
    private static Media mapMeta(java.sql.ResultSet rs,int n)throws java.sql.SQLException{
        return new Media(rs.getObject(1,UUID.class),rs.getString(2),rs.getInt(3),rs.getInt(4),rs.getInt(5),rs.getObject(6,OffsetDateTime.class));
    }
    private static Asset mapAsset(java.sql.ResultSet rs,int n)throws java.sql.SQLException{return new Asset(rs.getString(1),rs.getBytes(2));}
    private static <T> T one(List<T> rows){if(rows.isEmpty())throw error(HttpStatus.NOT_FOUND,"Not found");return rows.getFirst();}
    private static ResponseStatusException error(HttpStatus status,String reason){return new ResponseStatusException(status,reason);}
}
