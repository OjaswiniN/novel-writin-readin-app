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
@RequestMapping("/api/v1/admin")
class AdminController {
    private final JdbcTemplate jdbc;
    AdminController(JdbcTemplate jdbc){this.jdbc=jdbc;}
    record Staff(String role) {}
    record Metrics(long accounts,long activeAccounts,long suspendedAccounts,long readers,long writers,long books,long publishedBooks,
        long openReports,long groups,long feedback) {}
    record User(UUID id,String loginName,String status,OffsetDateTime createdAt,boolean staff) {}
    record Book(UUID id,String title,String authorHandle,String status,String moderationState,OffsetDateTime updatedAt) {}
    record Report(UUID id,String targetType,UUID targetId,String targetRole,String reason,String details,String status,OffsetDateTime createdAt) {}
    record Evidence(String targetType,UUID targetId,String content,UUID subjectAccount,boolean available) {}
    record Feedback(UUID id,String message,String status,OffsetDateTime createdAt) {}
    record Audit(UUID id,UUID actorId,String actorRole,String action,String targetType,UUID targetId,String reason,OffsetDateTime createdAt) {}
    record Reason(@NotBlank @Size(max=500) String reason) {}
    record Review(@NotBlank @Pattern(regexp="reviewing|resolved|dismissed") String status,@NotBlank @Size(max=500) String reason) {}
    record FeedbackReview(@NotBlank @Pattern(regexp="reviewing|resolved") String status,@NotBlank @Size(max=500) String reason) {}

    @GetMapping("/me")
    Staff me(@AuthenticationPrincipal UUID actor){return new Staff(staff(actor));}

    @GetMapping("/metrics")
    Metrics metrics(@AuthenticationPrincipal UUID actor) {
        staff(actor);
        return jdbc.queryForObject("""
            select (select count(*) from accounts),(select count(*) from accounts where status='active'),
            (select count(*) from accounts where status='suspended'),
            (select count(*) from role_profiles where role='reader'),(select count(*) from role_profiles where role='writer'),
            (select count(*) from books),(select count(*) from books where status='published'),
            (select count(*) from safety_reports where status in ('submitted','reviewing')),
            (select count(*) from community_groups),(select count(*) from user_feedback where status<>'resolved')
            """,(rs,n)->new Metrics(rs.getLong(1),rs.getLong(2),rs.getLong(3),rs.getLong(4),rs.getLong(5),
                rs.getLong(6),rs.getLong(7),rs.getLong(8),rs.getLong(9),rs.getLong(10)));
    }

    @GetMapping("/users")
    List<User> users(@AuthenticationPrincipal UUID actor,@RequestParam(required=false) UUID after,
        @RequestParam(required=false) String status,@RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        requireAdmin(actor);
        if(status!=null&&!List.of("active","deactivated","suspended").contains(status))throw error(HttpStatus.BAD_REQUEST,"Invalid status");
        String sql="select a.id,a.login_name,a.status,a.created_at,s.account_id is not null from accounts a left join admin_staff s on s.account_id=a.id where true";
        var args=new java.util.ArrayList<Object>();
        if(status!=null){sql+=" and a.status=?";args.add(status);}
        if(after!=null){sql+=" and a.id>?";args.add(after);}
        args.add(limit);
        return jdbc.query(sql+" order by a.id limit ?",(rs,n)->new User(rs.getObject(1,UUID.class),rs.getString(2),rs.getString(3),rs.getObject(4,OffsetDateTime.class),rs.getBoolean(5)),args.toArray());
    }

    @PostMapping("/users/{id}/suspend")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void suspend(@AuthenticationPrincipal UUID actor,@PathVariable UUID id,@Valid @RequestBody Reason input) {
        requireAdmin(actor);
        String state=one(jdbc.query("select status from accounts where id=? for update",(rs,n)->rs.getString(1),id));
        if(Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from admin_staff where account_id=?)",Boolean.class,id)))
            throw error(HttpStatus.FORBIDDEN,"Staff accounts require operator review");
        if(!state.equals("active"))throw error(HttpStatus.CONFLICT,"Only active accounts can be suspended");
        jdbc.update("update accounts set status='suspended' where id=?",id);
        jdbc.update("delete from sessions where account_id=?",id);
        audit(actor,"suspend","account",id,input.reason());
    }

    @PostMapping("/users/{id}/restore")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void restore(@AuthenticationPrincipal UUID actor,@PathVariable UUID id,@Valid @RequestBody Reason input) {
        requireAdmin(actor);
        int count=jdbc.update("update accounts set status='active' where id=? and status='suspended'",id);
        if(count==0)throw error(HttpStatus.CONFLICT,"Account is not suspended");
        audit(actor,"restore","account",id,input.reason());
    }

    @GetMapping("/books")
    List<Book> books(@AuthenticationPrincipal UUID actor,@RequestParam(required=false) UUID after,
        @RequestParam(required=false) String moderationState,@RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        staff(actor);
        if(moderationState!=null&&!List.of("blocked","clear").contains(moderationState))throw error(HttpStatus.BAD_REQUEST,"Invalid state");
        String sql="""
            select b.id,b.title,p.handle,b.status,b.moderation_state,b.updated_at from books b
            join role_profiles p on p.account_id=b.author_id and p.role='writer' where true
            """;
        var args=new java.util.ArrayList<Object>();
        if(moderationState!=null){sql+=" and b.moderation_state=?";args.add(moderationState);}
        if(after!=null){sql+=" and b.id>?";args.add(after);}
        args.add(limit);
        return jdbc.query(sql+" order by b.id limit ?",(rs,n)->new Book(rs.getObject(1,UUID.class),rs.getString(2),rs.getString(3),rs.getString(4),rs.getString(5),rs.getObject(6,OffsetDateTime.class)),args.toArray());
    }

    @PostMapping("/books/{id}/block")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void blockBook(@AuthenticationPrincipal UUID actor,@PathVariable UUID id,@Valid @RequestBody Reason input) {
        staff(actor);
        int changed=jdbc.update("update books set moderation_state='blocked',status='draft',published_at=null,updated_at=now() where id=?",id);
        if(changed==0)throw error(HttpStatus.NOT_FOUND,"Book not found");
        audit(actor,"block","book",id,input.reason());
    }
    @PostMapping("/books/{id}/restore")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void restoreBook(@AuthenticationPrincipal UUID actor,@PathVariable UUID id,@Valid @RequestBody Reason input) {
        staff(actor);
        int count=jdbc.update("update books set moderation_state='clear',updated_at=now() where id=? and moderation_state='blocked'",id);
        if(count==0)throw error(HttpStatus.CONFLICT,"Book is not blocked");
        audit(actor,"restore","book",id,input.reason());
    }

    @GetMapping("/reports")
    List<Report> reports(@AuthenticationPrincipal UUID actor,@RequestParam(required=false) String status,
        @RequestParam(required=false) OffsetDateTime before,@RequestParam(required=false) UUID beforeId,
        @RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        staff(actor);cursor(before,beforeId);
        if(status!=null&&!List.of("submitted","reviewing","resolved","dismissed").contains(status))throw error(HttpStatus.BAD_REQUEST,"Invalid state");
        String sql="select * from safety_reports where true";
        var args=new java.util.ArrayList<Object>();
        if(status!=null){sql+=" and status=?";args.add(status);}
        if(before!=null){sql+=" and (created_at,id)<(?,?)";args.add(before);args.add(beforeId);}
        args.add(limit);
        return jdbc.query(sql+" order by created_at desc,id desc limit ?",AdminController::mapReport,args.toArray());
    }

    @GetMapping("/reports/{id}/evidence")
    @Transactional
    Evidence evidence(@AuthenticationPrincipal UUID actor,@PathVariable UUID id) {
        staff(actor);Report r=report(id,false);
        // Access is scoped to one reported item. No arbitrary private conversation/history endpoint.
        List<Evidence> rows=switch(r.targetType()){
            case "profile" -> jdbc.query("select bio,account_id from role_profiles where account_id=? and role=?",(rs,n)->new Evidence(r.targetType(),r.targetId(),rs.getString(1),rs.getObject(2,UUID.class),true),r.targetId(),r.targetRole());
            case "book" -> evidenceQuery(r,"select title||E'\\n'||description,author_id from books where id=?");
            case "comment" -> evidenceQuery(r,"select body,author_account from chapter_comments where id=? and deleted_at is null");
            case "group" -> evidenceQuery(r,"select name||E'\\n'||description,null::uuid from community_groups where id=?");
            case "group_message" -> evidenceQuery(r,"select body,sender_account from group_messages where id=? and deleted_at is null");
            case "direct_message" -> evidenceQuery(r,"select m.body,case when m.sender_a then t.account_a else t.account_b end from direct_messages m join direct_threads t on t.id=m.thread_id where m.id=? and m.deleted_at is null");
            default -> List.of();
        };
        audit(actor,"view_evidence","report",id,"Reported item review");
        return rows.isEmpty()?new Evidence(r.targetType(),r.targetId(),null,null,false):rows.getFirst();
    }
    private List<Evidence> evidenceQuery(Report r,String sql){
        return jdbc.query(sql,(rs,n)->new Evidence(r.targetType(),r.targetId(),rs.getString(1),rs.getObject(2,UUID.class),true),r.targetId());
    }

    @PutMapping("/reports/{id}/status")
    @Transactional
    Report review(@AuthenticationPrincipal UUID actor,@PathVariable UUID id,@Valid @RequestBody Review input) {
        staff(actor);Report current=report(id,true);
        if(current.status().equals("resolved")||current.status().equals("dismissed"))throw error(HttpStatus.CONFLICT,"Report is already closed");
        jdbc.update("update safety_reports set status=? where id=?",input.status(),id);
        audit(actor,"report_"+input.status(),"report",id,input.reason());
        return report(id,false);
    }

    @PostMapping("/reports/{id}/hide-content")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void hideReported(@AuthenticationPrincipal UUID actor,@PathVariable UUID id,@Valid @RequestBody Reason input) {
        staff(actor);Report r=report(id,true);
        switch(r.targetType()) {
            case "comment" -> jdbc.update("update chapter_comments set body='',deleted_at=coalesce(deleted_at,now()) where id=?",r.targetId());
            case "group_message" -> {
                // Group lock follows the same ordering as member chat and pin operations.
                var groups=jdbc.query("select g.id from community_groups g join group_messages m on m.group_id=g.id where m.id=? for update of g",(rs,n)->rs.getObject(1,UUID.class),r.targetId());
                if(!groups.isEmpty()){
                    jdbc.update("update group_messages set body='',deleted_at=coalesce(deleted_at,now()) where id=?",r.targetId());
                    jdbc.update("delete from group_pins where message_id=?",r.targetId());
                }
            }
            case "direct_message" -> jdbc.update("update direct_messages set body='',deleted_at=coalesce(deleted_at,now()) where id=?",r.targetId());
            default -> throw error(HttpStatus.BAD_REQUEST,"Use the specific moderation endpoint for this target");
        }
        audit(actor,"hide_reported_content","report",id,input.reason());
    }

    @GetMapping("/feedback")
    List<Feedback> feedback(@AuthenticationPrincipal UUID actor,@RequestParam(required=false) OffsetDateTime before,
        @RequestParam(required=false) UUID beforeId,@RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        requireAdmin(actor);cursor(before,beforeId);
        String sql="select id,message,status,created_at from user_feedback";
        org.springframework.jdbc.core.RowMapper<Feedback> mapper=(rs,n)->new Feedback(rs.getObject(1,UUID.class),rs.getString(2),rs.getString(3),rs.getObject(4,OffsetDateTime.class));
        return before==null?jdbc.query(sql+" order by created_at desc,id desc limit ?",mapper,limit):
            jdbc.query(sql+" where (created_at,id)<(?,?) order by created_at desc,id desc limit ?",mapper,before,beforeId,limit);
    }
    @PutMapping("/feedback/{id}/status")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void reviewFeedback(@AuthenticationPrincipal UUID actor,@PathVariable UUID id,@Valid @RequestBody FeedbackReview input) {
        requireAdmin(actor);
        if(jdbc.update("update user_feedback set status=? where id=? and status<>'resolved'",input.status(),id)==0)
            throw error(HttpStatus.CONFLICT,"Feedback unavailable or closed");
        audit(actor,"feedback_"+input.status(),"feedback",id,input.reason());
    }

    @GetMapping("/audit")
    List<Audit> auditList(@AuthenticationPrincipal UUID actor,@RequestParam(required=false) OffsetDateTime before,
        @RequestParam(required=false) UUID beforeId,@RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        requireAdmin(actor);cursor(before,beforeId);
        String sql="select id,actor_id,actor_role,action,target_type,target_id,reason,created_at from admin_audit";
        org.springframework.jdbc.core.RowMapper<Audit> mapper=(rs,n)->new Audit(rs.getObject(1,UUID.class),rs.getObject(2,UUID.class),
            rs.getString(3),rs.getString(4),rs.getString(5),rs.getObject(6,UUID.class),rs.getString(7),rs.getObject(8,OffsetDateTime.class));
        return before==null?jdbc.query(sql+" order by created_at desc,id desc limit ?",mapper,limit):
            jdbc.query(sql+" where (created_at,id)<(?,?) order by created_at desc,id desc limit ?",mapper,before,beforeId,limit);
    }
    private Report report(UUID id,boolean lock){return one(jdbc.query("select * from safety_reports where id=?"+(lock?" for update":""),AdminController::mapReport,id));}
    private static Report mapReport(java.sql.ResultSet rs,int n)throws java.sql.SQLException{
        return new Report(rs.getObject("id",UUID.class),rs.getString("target_type"),rs.getObject("target_id",UUID.class),
            rs.getString("target_role"),rs.getString("reason"),rs.getString("details"),rs.getString("status"),rs.getObject("created_at",OffsetDateTime.class));
    }
    private String staff(UUID actor) {
        var roles=jdbc.query("select s.staff_role from admin_staff s join accounts a on a.id=s.account_id where s.account_id=? and a.status='active'",(rs,n)->rs.getString(1),actor);
        if(roles.isEmpty())throw error(HttpStatus.FORBIDDEN,"Staff access required");
        return roles.getFirst();
    }
    private void requireAdmin(UUID actor){if(!staff(actor).equals("admin"))throw error(HttpStatus.FORBIDDEN,"Admin access required");}
    private void audit(UUID actor,String action,String type,UUID target,String reason){
        jdbc.update("insert into admin_audit(actor_id,actor_role,action,target_type,target_id,reason) values (?,?,?,?,?,?)",actor,staff(actor),action,type,target,reason.strip());
    }
    private static void cursor(OffsetDateTime before,UUID id){if((before==null)!=(id==null))throw error(HttpStatus.BAD_REQUEST,"Provide both cursor fields");}
    private static <T> T one(List<T> rows){if(rows.isEmpty())throw error(HttpStatus.NOT_FOUND,"Not found");return rows.getFirst();}
    private static ResponseStatusException error(HttpStatus status,String reason){return new ResponseStatusException(status,reason);}
}
