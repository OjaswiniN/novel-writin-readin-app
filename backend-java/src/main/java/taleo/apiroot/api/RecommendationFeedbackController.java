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
@RequestMapping("/api/v1/reader/recommendation-feedback")
class RecommendationFeedbackController {
    private final JdbcTemplate jdbc;
    RecommendationFeedbackController(JdbcTemplate jdbc){this.jdbc=jdbc;}
    record Input(@NotBlank @Pattern(regexp="more_like_this|not_interested|hide_author") String choice){}
    record Saved(UUID id,String choice){}
    record Feedback(UUID id,String choice,String label,OffsetDateTime updatedAt){}

    @PutMapping("/books/{bookId}")
    @Transactional
    Saved save(@AuthenticationPrincipal UUID account,@PathVariable UUID bookId,@Valid @RequestBody Input input){
        var authors=jdbc.query("""
            select b.author_id from books b join accounts a on a.id=b.author_id
            where b.id=? and b.status='published' and b.moderation_state='clear' and a.status='active' and b.author_id<>?
            and not exists(select 1 from account_blocks ab where (ab.blocker=? and ab.blocked=b.author_id) or (ab.blocked=? and ab.blocker=b.author_id))
            """,(rs,n)->rs.getObject(1,UUID.class),bookId,account,account,account);
        if(authors.isEmpty())throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Story unavailable");
        UUID id;
        if(input.choice().equals("hide_author")){
            id=jdbc.queryForObject("""
                insert into reader_recommendation_feedback(account_id,author_id,choice) values (?,?,'hide_author')
                on conflict(account_id,author_id) do update set updated_at=now() returning id
                """,UUID.class,account,authors.getFirst());
        }else{
            id=jdbc.queryForObject("""
                insert into reader_recommendation_feedback(account_id,book_id,choice) values (?,?,?)
                on conflict(account_id,book_id) do update set choice=excluded.choice,updated_at=now() returning id
                """,UUID.class,account,bookId,input.choice());
        }
        return new Saved(id,input.choice());
    }

    @GetMapping
    List<Feedback> list(@AuthenticationPrincipal UUID account,
        @RequestParam(required=false) OffsetDateTime before,@RequestParam(required=false) UUID beforeId,
        @RequestParam(defaultValue="30") @Min(1) @Max(100) int limit){
        if((before==null)!=(beforeId==null))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Provide both cursor fields");
        String sql="""
            select f.id,f.choice,f.updated_at,
                case when a.status='active' and not exists(select 1 from account_blocks ab
                    where (ab.blocker=f.account_id and ab.blocked=a.id) or (ab.blocked=f.account_id and ab.blocker=a.id))
                    then case when f.choice='hide_author' then p.display_name
                        when b.status='published' and b.moderation_state='clear' then b.title end end as label
            from reader_recommendation_feedback f left join books b on b.id=f.book_id
            left join accounts a on a.id=coalesce(f.author_id,b.author_id)
            left join role_profiles p on p.account_id=a.id and p.role='writer'
            where f.account_id=?
            """;
        var args=new java.util.ArrayList<Object>();args.add(account);
        if(before!=null){sql+=" and (f.updated_at,f.id)<(?,?)";args.add(before);args.add(beforeId);}
        args.add(limit);
        return jdbc.query(sql+" order by f.updated_at desc,f.id desc limit ?",(rs,n)->new Feedback(
            rs.getObject("id",UUID.class),rs.getString("choice"),rs.getString("label"),rs.getObject("updated_at",OffsetDateTime.class)),args.toArray());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void remove(@AuthenticationPrincipal UUID account,@PathVariable UUID id){
        jdbc.update("delete from reader_recommendation_feedback where account_id=? and id=?",account,id);
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void reset(@AuthenticationPrincipal UUID account){
        jdbc.update("delete from reader_recommendation_feedback where account_id=?",account);
    }
}
