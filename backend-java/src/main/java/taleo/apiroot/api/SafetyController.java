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
@RequestMapping("/api/v1/safety/{role}")
class SafetyController {
    private final JdbcTemplate jdbc;
    SafetyController(JdbcTemplate jdbc){this.jdbc=jdbc;}
    record Permissions(@NotBlank @Pattern(regexp="everyone|following|nobody") String dmPolicy,
                       @NotBlank @Pattern(regexp="everyone|following|nobody") String invitePolicy) {}
    record Blocked(String role,String handle,String displayName,OffsetDateTime createdAt) {}
    record ReportInput(@NotBlank @Pattern(regexp="harassment|spam|hate|sexual_content|copyright|other") String reason,
                       @NotNull @Size(max=2000) String details) {}
    record Report(UUID id,String targetType,String reason,String status,OffsetDateTime createdAt,String details) {}

    @GetMapping("/permissions")
    Permissions permissions(@AuthenticationPrincipal UUID account,@PathVariable String role) {
        profile(account,role);
        var rows=jdbc.query("select dm_policy,invite_policy from profile_permissions where account_id=? and profile_role=?",
            (rs,n)->new Permissions(rs.getString(1),rs.getString(2)),account,role);
        return rows.isEmpty()?new Permissions("everyone","everyone"):rows.getFirst();
    }

    @PutMapping("/permissions")
    Permissions setPermissions(@AuthenticationPrincipal UUID account,@PathVariable String role,@Valid @RequestBody Permissions input) {
        profile(account,role);
        jdbc.update("""
            insert into profile_permissions(account_id,profile_role,dm_policy,invite_policy) values (?,?,?,?)
            on conflict(account_id,profile_role) do update set dm_policy=excluded.dm_policy,invite_policy=excluded.invite_policy
            """,account,role,input.dmPolicy(),input.invitePolicy());
        return input;
    }

    @GetMapping("/blocks")
    List<Blocked> blocks(@AuthenticationPrincipal UUID account,@PathVariable String role,
        @RequestParam(required=false) String afterRole,@RequestParam(required=false) String afterHandle,
        @RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        profile(account,role);
        if((afterRole==null)!=(afterHandle==null))throw error(HttpStatus.BAD_REQUEST,"Provide both cursor fields");
        String sql="""
            select p.role,p.handle,p.display_name,b.created_at from account_blocks b
            join role_profiles p on p.account_id=b.blocked and p.role=b.blocked_role where b.blocker=?
            """;
        org.springframework.jdbc.core.RowMapper<Blocked> mapper=(rs,n)->new Blocked(rs.getString(1),rs.getString(2),rs.getString(3),rs.getObject(4,OffsetDateTime.class));
        return afterRole==null?jdbc.query(sql+" order by p.role,p.handle limit ?",mapper,account,limit):
            jdbc.query(sql+" and (p.role,p.handle)>(?,?) order by p.role,p.handle limit ?",mapper,account,afterRole,afterHandle,limit);
    }

    @PutMapping("/blocks/{targetRole}/{handle}")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void block(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable String targetRole,@PathVariable String handle) {
        profile(account,role);UUID target=target(targetRole,handle);
        if(account.equals(target))throw error(HttpStatus.BAD_REQUEST,"Cannot block yourself");
        jdbc.update("insert into account_blocks(blocker,blocked,blocked_role) values (?,?,?) on conflict do nothing",account,target,targetRole);
        jdbc.update("delete from profile_follows where (follower_account=? and target_account=?) or (follower_account=? and target_account=?)",
            account,target,target,account);
    }

    @DeleteMapping("/blocks/{targetRole}/{handle}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void unblock(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable String targetRole,@PathVariable String handle) {
        profile(account,role);
        jdbc.update("delete from account_blocks where blocker=? and blocked=?",account,target(targetRole,handle));
    }

    @PostMapping("/reports/profile/{targetRole}/{handle}")
    @Transactional
    @ResponseStatus(HttpStatus.CREATED)
    Report reportProfile(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable String targetRole,
        @PathVariable String handle,@Valid @RequestBody ReportInput input) {
        profile(account,role);UUID id=target(targetRole,handle);
        if(id.equals(account))throw error(HttpStatus.BAD_REQUEST,"Cannot report yourself");
        return report(account,role,"profile",id,targetRole,input);
    }

    @PostMapping("/reports/{type}/{targetId}")
    @Transactional
    @ResponseStatus(HttpStatus.CREATED)
    Report reportContent(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable String type,
        @PathVariable UUID targetId,@Valid @RequestBody ReportInput input) {
        profile(account,role);
        boolean accessible=switch(type) {
            case "book" -> exists("select exists(select 1 from books where id=? and status='published')",targetId);
            case "comment" -> exists("""
                select exists(select 1 from chapter_comments c join books b on b.id=c.book_id
                join chapters ch on ch.id=c.chapter_id where c.id=? and c.deleted_at is null
                and b.status='published' and c.chapter_revision=ch.published_revision)
                """,targetId);
            case "group" -> exists("""
                select exists(select 1 from community_groups g where g.id=? and (g.visibility='public'
                or exists(select 1 from group_members m where m.group_id=g.id and m.account_id=? and m.profile_role=?)))
                """,targetId,account,role);
            case "group_message" -> exists("""
                select exists(select 1 from group_messages gm join group_members m on m.group_id=gm.group_id
                where gm.id=? and m.account_id=? and m.profile_role=? and gm.deleted_at is null)
                """,targetId,account,role);
            case "direct_message" -> exists("""
                select exists(select 1 from direct_messages dm join direct_threads t on t.id=dm.thread_id
                where dm.id=? and dm.deleted_at is null and t.state='accepted'
                and ((t.account_a=? and t.role_a=?) or (t.account_b=? and t.role_b=?)))
                """,targetId,account,role,account,role);
            default -> throw error(HttpStatus.BAD_REQUEST,"Invalid report type");
        };
        if(!accessible)throw error(HttpStatus.NOT_FOUND,"Report target not found");
        return report(account,role,type,targetId,null,input);
    }

    @GetMapping("/reports")
    List<Report> reports(@AuthenticationPrincipal UUID account,@PathVariable String role,
        @RequestParam(required=false) OffsetDateTime before,@RequestParam(required=false) UUID beforeId,
        @RequestParam(required=false) String status,@RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        profile(account,role);
        if((before==null)!=(beforeId==null))throw error(HttpStatus.BAD_REQUEST,"Provide both cursor fields");
        if(status!=null&&!List.of("submitted","reviewing","resolved","dismissed").contains(status))throw error(HttpStatus.BAD_REQUEST,"Invalid status");
        String sql="select id,target_type,reason,status,created_at,details from safety_reports where reporter=? and reporter_role=?";
        var args=new java.util.ArrayList<Object>();
        args.add(account);args.add(role);
        if(status!=null){sql+=" and status=?";args.add(status);}
        if(before!=null){sql+=" and (created_at,id)<(?,?)";args.add(before);args.add(beforeId);}
        args.add(limit);
        return jdbc.query(sql+" order by created_at desc,id desc limit ?",SafetyController::mapReport,args.toArray());
    }

    private Report report(UUID account,String role,String type,UUID target,String targetRole,ReportInput input) {
        var active=jdbc.query("select status from accounts where id=? for update",(rs,n)->rs.getString(1),account);
        if(active.isEmpty()||!active.getFirst().equals("active"))throw error(HttpStatus.FORBIDDEN,"Account unavailable");
        var existing=jdbc.query("""
            select id,target_type,reason,status,created_at,details from safety_reports
            where reporter=? and reporter_role=? and target_type=? and target_id=? and target_role is not distinct from cast(? as text)
            and reason=? and status in ('submitted','reviewing') order by created_at desc limit 1
            """,SafetyController::mapReport,account,role,type,target,targetRole,input.reason());
        if(!existing.isEmpty())return existing.getFirst();
        Long count=jdbc.queryForObject("select count(*) from safety_reports where reporter=? and created_at>now()-interval '24 hours'",Long.class,account);
        if(count!=null&&count>=30)throw error(HttpStatus.TOO_MANY_REQUESTS,"Daily report limit reached");
        UUID id=UUID.randomUUID();
        return jdbc.queryForObject("""
            insert into safety_reports(id,reporter,reporter_role,target_type,target_id,target_role,reason,details)
            values (?,?,?,?,?,?,?,?) returning id,target_type,reason,status,created_at,details
            """,SafetyController::mapReport,id,account,role,type,target,targetRole,input.reason(),input.details());
    }
    private boolean exists(String sql,Object...args){return Boolean.TRUE.equals(jdbc.queryForObject(sql,Boolean.class,args));}
    private void profile(UUID account,String role) {
        validateRole(role);
        if(!exists("select exists(select 1 from role_profiles where account_id=? and role=?)",account,role))throw error(HttpStatus.FORBIDDEN,"Create this profile first");
    }
    private UUID target(String role,String handle) {
        validateRole(role);
        var rows=jdbc.query("select account_id from role_profiles where role=? and handle=?",(rs,n)->rs.getObject(1,UUID.class),role,handle.toLowerCase(Locale.ROOT));
        if(rows.isEmpty())throw error(HttpStatus.NOT_FOUND,"Profile not found");
        return rows.getFirst();
    }
    private static Report mapReport(java.sql.ResultSet rs,int n)throws java.sql.SQLException {
        return new Report(rs.getObject(1,UUID.class),rs.getString(2),rs.getString(3),rs.getString(4),rs.getObject(5,OffsetDateTime.class),rs.getString(6));
    }
    private static void validateRole(String role){if(!role.equals("reader")&&!role.equals("writer"))throw error(HttpStatus.BAD_REQUEST,"Invalid profile role");}
    private static ResponseStatusException error(HttpStatus status,String reason){return new ResponseStatusException(status,reason);}
}
