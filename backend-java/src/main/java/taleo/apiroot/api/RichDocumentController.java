package taleo.apiroot.api;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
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
class RichDocumentController {
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    RichDocumentController(JdbcTemplate jdbc,ObjectMapper json){this.jdbc=jdbc;this.json=json;}

    enum Kind { PARAGRAPH, HEADING, QUOTE, BULLET, NUMBERED, IMAGE }
    enum Alignment { LEFT, CENTER, RIGHT, JUSTIFY }
    enum Font { SERIF, SANS, MONO, HANDWRITING }
    enum Mark { BOLD, ITALIC, UNDERLINE, STRIKE }
    record Span(@NotNull @Size(max=200000) String text,@NotNull @Size(max=4) List<@NotNull Mark> marks) {}
    record Block(@NotNull Kind kind,@NotNull @Size(max=1000) List<@NotNull @Valid Span> spans,
        UUID assetId,@Size(max=300) String alt,Alignment alignment,@Min(1) @Max(3) Integer headingLevel) {}
    record TitleStyle(@NotNull Font font,@NotNull Alignment alignment,@NotNull Boolean bold,@NotNull Boolean italic) {}
    record Document(@NotNull @Min(1) @Max(1) Integer schemaVersion,
        @NotNull @Size(max=1000) List<@NotNull @Valid Block> blocks,UUID backgroundAssetId,@Valid TitleStyle titleStyle) {}
    record Save(@NotNull @Min(1) Integer expectedRevision,@NotBlank @Size(max=200) String title,@NotNull @Valid Document document) {}
    record RichChapter(UUID id,int revision,String title,String body,Document document,OffsetDateTime savedAt) {}
    record DraftRow(int revision,String title,String body,String document,OffsetDateTime savedAt) {}

    @GetMapping("/writer/books/{book}/chapters/{chapter}/rich-draft")
    RichChapter draft(@AuthenticationPrincipal UUID account,@PathVariable UUID book,@PathVariable UUID chapter) {
        ownBook(account,book,false);
        return read(chapter,number(book,chapter));
    }

    @PutMapping("/writer/books/{book}/chapters/{chapter}/rich-draft")
    @Transactional
    RichChapter save(@AuthenticationPrincipal UUID account,@PathVariable UUID book,@PathVariable UUID chapter,@Valid @RequestBody Save input) {
        ownBook(account,book,true);
        int current=number(book,chapter);
        if(current!=input.expectedRevision())throw error(HttpStatus.CONFLICT,"Draft changed; reload before saving");
        Set<UUID> assets=new HashSet<>();
        String body=project(input.document(),assets);
        if(assets.size()>20)throw error(HttpStatus.BAD_REQUEST,"Too many images");
        for(UUID media:assets) {
            if(!Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from book_media where book_id=? and id=?)",Boolean.class,book,media)))
                throw error(HttpStatus.BAD_REQUEST,"Image does not belong to this book");
        }
        String document;
        try{document=json.writeValueAsString(input.document());}
        catch(com.fasterxml.jackson.core.JsonProcessingException e){throw error(HttpStatus.BAD_REQUEST,"Invalid document");}
        if(document.getBytes(StandardCharsets.UTF_8).length>1048576)throw error(HttpStatus.BAD_REQUEST,"Document exceeds 1 MiB");
        DraftRow old=row(chapter,current);
        if(old.title().equals(input.title().strip())&&old.document()!=null&&sameDocument(old.document(),document))return read(chapter,current);
        int next=current+1;
        jdbc.update("insert into chapter_revisions(chapter_id,revision,title,body,rich_document) values (?,?,?,?,cast(? as jsonb))",
            chapter,next,input.title().strip(),body,document);
        for(UUID media:assets)jdbc.update("insert into chapter_revision_media(book_id,chapter_id,revision,media_id) values (?,?,?,?)",
            book,chapter,next,media);
        jdbc.update("update chapters set draft_revision=? where id=?",next,chapter);
        jdbc.update("update books set updated_at=now() where id=?",book);
        return read(chapter,next);
    }

    @GetMapping("/writer/books/{book}/chapters/{chapter}/rich-revisions/{revision}")
    RichChapter historical(@AuthenticationPrincipal UUID account,@PathVariable UUID book,@PathVariable UUID chapter,@PathVariable @Min(1) int revision) {
        ownBook(account,book,false);number(book,chapter);
        return read(chapter,revision);
    }

    @GetMapping("/reader/books/{book}/chapters/{chapter}/rich")
    @Transactional
    RichChapter published(@PathVariable UUID book,@PathVariable UUID chapter) {
        // Serialize against book publication and unpublication.
        one(jdbc.query("select id from books where id=? and status='published' for share",(rs,n)->rs.getObject(1,UUID.class),book));
        int revision=one(jdbc.query("select published_revision from chapters where book_id=? and id=? and published_revision is not null",
            (rs,n)->rs.getInt(1),book,chapter));
        return read(chapter,revision);
    }

    private String project(Document doc,Set<UUID> assets) {
        if(doc.backgroundAssetId()!=null)assets.add(doc.backgroundAssetId());
        List<String> paragraphs=new ArrayList<>();
        int total=0;
        for(Block block:doc.blocks()) {
            String text;
            if(block.kind()==Kind.IMAGE) {
                if(block.assetId()==null||!block.spans().isEmpty()||block.headingLevel()!=null)
                    throw error(HttpStatus.BAD_REQUEST,"Invalid image block");
                assets.add(block.assetId());text="";
            } else {
                if(block.assetId()!=null||block.alt()!=null||(block.kind()==Kind.HEADING)!=(block.headingLevel()!=null))
                    throw error(HttpStatus.BAD_REQUEST,"Invalid text block");
                var builder=new StringBuilder();
                for(Span span:block.spans()){
                    if(span.text().length()>200000-total)throw error(HttpStatus.BAD_REQUEST,"Chapter exceeds text limit");
                    total+=span.text().length();builder.append(span.text());
                }
                text=builder.toString();
            }
            if(!paragraphs.isEmpty())total++;
            if(total>200000)throw error(HttpStatus.BAD_REQUEST,"Chapter exceeds text limit");
            paragraphs.add(text);
        }
        return String.join("\n",paragraphs);
    }

    private RichChapter read(UUID chapter,int revision){
        DraftRow row=row(chapter,revision);Document document;
        if(row.document()==null){
            document=new Document(1,List.of(new Block(Kind.PARAGRAPH,List.of(new Span(row.body(),List.of())),null,null,Alignment.LEFT,null)),null,null);
        }else{
            try{document=json.readValue(row.document(),Document.class);}
            catch(com.fasterxml.jackson.core.JsonProcessingException e){throw new IllegalStateException("Stored document invalid",e);}
        }
        return new RichChapter(chapter,row.revision(),row.title(),row.body(),document,row.savedAt());
    }
    private boolean sameDocument(String old,String current){
        try{return json.readTree(old).equals(json.readTree(current));}
        catch(com.fasterxml.jackson.core.JsonProcessingException e){throw new IllegalStateException("Stored document invalid",e);}
    }
    private DraftRow row(UUID chapter,int revision){
        return one(jdbc.query("select revision,title,body,rich_document::text,saved_at from chapter_revisions where chapter_id=? and revision=?",
            (rs,n)->new DraftRow(rs.getInt(1),rs.getString(2),rs.getString(3),rs.getString(4),rs.getObject(5,OffsetDateTime.class)),chapter,revision));
    }
    private int number(UUID book,UUID chapter){
        return one(jdbc.query("select draft_revision from chapters where book_id=? and id=?",(rs,n)->rs.getInt(1),book,chapter));
    }
    private void ownBook(UUID account,UUID book,boolean lock){
        one(jdbc.query("select id from books where id=? and author_id=?"+(lock?" for update":""),(rs,n)->rs.getObject(1,UUID.class),book,account));
    }
    private static <T> T one(List<T> rows){if(rows.isEmpty())throw error(HttpStatus.NOT_FOUND,"Not found");return rows.getFirst();}
    private static ResponseStatusException error(HttpStatus status,String reason){return new ResponseStatusException(status,reason);}
}
