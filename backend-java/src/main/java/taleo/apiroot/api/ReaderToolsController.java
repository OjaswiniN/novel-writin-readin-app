package taleo.apiroot.api;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/v1")
class ReaderToolsController {
 private final JdbcTemplate jdbc;
 ReaderToolsController(JdbcTemplate jdbc){this.jdbc=jdbc;}
 record CharacterNote(@NotBlank @Size(max=100) String name,@NotBlank @Size(max=1000) String details){}
 record GuideInput(@NotNull @Min(1) Integer expectedRevision,@NotNull @Size(max=2000) String recap,
                   @NotNull @Size(max=20) List<@Valid CharacterNote> characters){}
 record Guide(UUID chapterId,int revision,int ordinal,String title,String recap,List<CharacterNote> characters){}
 record SearchChapter(UUID chapterId,int revision,int ordinal,String title,String body){}
 record SearchHit(UUID chapterId,int revision,int ordinal,String title,int offset,String excerpt){}
 record CompletionStats(long completedChapters,long completedBooks){}
 private static ResponseStatusException error(HttpStatus status,String message){return new ResponseStatusException(status,message);}
 private int publishedOrdinal(UUID book,UUID chapter){
  var rows=jdbc.query("""
    select c.ordinal from chapters c join books b on b.id=c.book_id
    where c.book_id=? and c.id=? and b.status='published' and c.published_revision is not null
    """,(rs,n)->rs.getInt(1),book,chapter);
  if(rows.isEmpty())throw error(HttpStatus.NOT_FOUND,"Published chapter not found");
  return rows.getFirst();
 }
 private Guide writerGuide(UUID owner,UUID book,UUID chapter,boolean lock){
  var rows=jdbc.query("""
    select c.id,r.revision,c.ordinal,r.title,coalesce(g.recap,'') recap
    from chapters c join books b on b.id=c.book_id
    join chapter_revisions r on r.chapter_id=c.id and r.revision=c.published_revision
    left join chapter_reader_guides g on g.chapter_id=c.id and g.revision=r.revision
    where b.id=? and b.author_id=? and c.id=?
    """+(lock?" for update of c":""),(rs,n)->new Guide(rs.getObject("id",UUID.class),rs.getInt("revision"),rs.getInt("ordinal"),rs.getString("title"),rs.getString("recap"),new ArrayList<>()),book,owner,chapter);
  if(rows.isEmpty())throw error(HttpStatus.NOT_FOUND,"Owned published chapter not found");
  Guide g=rows.getFirst();
  g.characters().addAll(jdbc.query("select name,details from chapter_guide_characters where chapter_id=? and revision=? order by lower(name),name",(rs,n)->new CharacterNote(rs.getString(1),rs.getString(2)),chapter,g.revision()));
  return g;
 }
 @GetMapping("/writer/books/{book}/chapters/{chapter}/reader-guide")
 Guide getGuide(@AuthenticationPrincipal UUID owner,@PathVariable UUID book,@PathVariable UUID chapter){return writerGuide(owner,book,chapter,false);}
 @PutMapping("/writer/books/{book}/chapters/{chapter}/reader-guide")
 @Transactional
 Guide saveGuide(@AuthenticationPrincipal UUID owner,@PathVariable UUID book,@PathVariable UUID chapter,@Valid @RequestBody GuideInput input){
  Guide g=writerGuide(owner,book,chapter,true);
  if(g.revision()!=input.expectedRevision())throw error(HttpStatus.CONFLICT,"Published revision changed; reload the guide");
  Set<String> names=new HashSet<>();
  for(CharacterNote note:input.characters()){
   if(note==null||!names.add(note.name().strip().toLowerCase(Locale.ROOT)))throw error(HttpStatus.BAD_REQUEST,"Use unique character names");
  }
  jdbc.update("insert into chapter_reader_guides(chapter_id,revision,recap) values (?,?,?) on conflict(chapter_id,revision) do update set recap=excluded.recap",chapter,g.revision(),input.recap().strip());
  jdbc.update("delete from chapter_guide_characters where chapter_id=? and revision=?",chapter,g.revision());
  for(CharacterNote note:input.characters())jdbc.update("insert into chapter_guide_characters(chapter_id,revision,name,details) values (?,?,?,?)",chapter,g.revision(),note.name().strip(),note.details().strip());
  return writerGuide(owner,book,chapter,false);
 }
 @GetMapping("/reader/books/{book}/guides")
 List<Guide> guides(@AuthenticationPrincipal UUID account,@PathVariable UUID book,@RequestParam UUID throughChapterId){
  int ordinal=publishedOrdinal(book,throughChapterId);
  Map<UUID,Guide> result=new LinkedHashMap<>();
  jdbc.query("""
    with eligible as (
      select c.id,c.ordinal,r.revision,r.title,g.recap
      from chapters c join books b on b.id=c.book_id
      join chapter_revisions r on r.chapter_id=c.id and r.revision=c.published_revision
      join chapter_reader_guides g on g.chapter_id=c.id and g.revision=r.revision
      join reader_chapter_completions p on p.chapter_id=c.id and p.revision=r.revision and p.account_id=?
      where b.status='published' and b.id=? and c.ordinal<=?
      order by c.ordinal desc limit 50
    )
    select e.*,n.name,n.details from eligible e left join chapter_guide_characters n on n.chapter_id=e.id and n.revision=e.revision
    order by e.ordinal desc,lower(n.name),n.name
    """,(org.springframework.jdbc.core.RowCallbackHandler) rs->{
      UUID id=rs.getObject("id",UUID.class);Guide g=result.get(id);
      if(g==null){g=new Guide(id,rs.getInt("revision"),rs.getInt("ordinal"),rs.getString("title"),rs.getString("recap"),new ArrayList<>());result.put(id,g);}
      if(rs.getString("name")!=null)g.characters().add(new CharacterNote(rs.getString("name"),rs.getString("details")));
    },account,book,ordinal);
  return new ArrayList<>(result.values());
 }
 @GetMapping("/reader/books/{book}/search")
 List<SearchHit> search(@AuthenticationPrincipal UUID account,@PathVariable UUID book,
  @RequestParam @Size(min=2,max=100) String q,@RequestParam(defaultValue="false") boolean includeUnread,
  @RequestParam(defaultValue="0") @Min(0) int afterOrdinal){
  String term=q.strip();if(term.length()<2)throw error(HttpStatus.BAD_REQUEST,"Enter at least two characters");
  var rows=jdbc.query("""
    select c.id,c.ordinal,r.revision,r.title,r.body from chapters c join books b on b.id=c.book_id
    join chapter_revisions r on r.chapter_id=c.id and r.revision=c.published_revision
    where b.id=? and b.status='published' and c.ordinal>? and strpos(lower(r.body),lower(?))>0
    and (? or exists(select 1 from reader_chapter_completions p where p.account_id=? and p.chapter_id=c.id and p.revision=r.revision))
    order by c.ordinal limit 30
    """,(rs,n)->new SearchChapter(rs.getObject("id",UUID.class),rs.getInt("revision"),rs.getInt("ordinal"),rs.getString("title"),rs.getString("body")),book,afterOrdinal,term,includeUnread,account);
  Pattern pattern=Pattern.compile(Pattern.quote(term),Pattern.CASE_INSENSITIVE|Pattern.UNICODE_CASE);
  List<SearchHit> hits=new ArrayList<>();
  for(SearchChapter row:rows){
   var m=pattern.matcher(row.body());if(!m.find())continue;
   int start=row.body().codePointCount(0,m.start()),end=row.body().codePointCount(0,m.end()),length=row.body().codePointCount(0,row.body().length());
   int left=Math.max(0,start-70),right=Math.min(length,end+70);
   String excerpt=(left>0?"…":"")+row.body().substring(row.body().offsetByCodePoints(0,left),row.body().offsetByCodePoints(0,right))+(right<length?"…":"");
   hits.add(new SearchHit(row.chapterId(),row.revision(),row.ordinal(),row.title(),start,excerpt));
  }
  return hits;
 }
 @GetMapping("/reader/activity/completions")
 CompletionStats completions(@AuthenticationPrincipal UUID account){
  return jdbc.queryForObject("""
    with current_completed as (
      select c.id,c.book_id from reader_chapter_completions p join chapters c on c.id=p.chapter_id and c.published_revision=p.revision
      join books b on b.id=c.book_id where p.account_id=? and b.status='published'
    )
    select (select count(*) from current_completed) chapters,
    (select count(*) from (select distinct book_id from current_completed) x
      where not exists(select 1 from chapters c where c.book_id=x.book_id and c.published_revision is not null
      and not exists(select 1 from current_completed p where p.id=c.id))) books
    """,(rs,n)->new CompletionStats(rs.getLong("chapters"),rs.getLong("books")),account);
 }
}
