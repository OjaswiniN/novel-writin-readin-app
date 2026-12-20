package taleo.apiroot.api;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/chat/{role}")
class MessagingController {
    private final JdbcTemplate jdbc;
    private final PrivacyRules privacy;
    MessagingController(JdbcTemplate jdbc,PrivacyRules privacy) {this.jdbc=jdbc;this.privacy=privacy;}
    record Recipient(@NotBlank @Pattern(regexp="reader|writer") String role,@NotBlank @Pattern(regexp="[a-zA-Z0-9_]{3,32}") String handle) {}
    record Text(@NotBlank @Size(max=4000) String body) {}
    record Decision(@NotNull Boolean accept) {}
    record ThreadView(UUID id,String peerRole,String peerHandle,String peerName,String state,boolean requestedByMe,OffsetDateTime updatedAt) {}
    record ThreadRow(UUID id,UUID a,String roleA,UUID b,String roleB,boolean requesterA,String state,OffsetDateTime updatedAt) {}
    record Target(UUID id,String role) {}
    record DirectMessage(UUID id,String body,boolean mine,boolean deleted,OffsetDateTime createdAt) {}
    record GroupMessage(UUID id,String authorRole,String authorHandle,String authorName,String body,boolean mine,boolean deleted,OffsetDateTime createdAt) {}
    record GroupMember(String memberRole) {}
    record Notice(UUID id,String category,UUID resourceId,UUID contextId,OffsetDateTime createdAt,OffsetDateTime readAt,String bookTitle,String chapterTitle,String authorName) {}
    record Preference(String category,boolean inApp,boolean email) {}
    record PreferenceInput(@NotNull Boolean inApp,@NotNull Boolean email) {}
    record Unread(long count) {}
    private static final List<String> CATEGORIES=List.of("follow","comment","reply","award","vote","mention","group_invite","group_message","dm_request","direct_message","book_update");

    @PostMapping("/direct")
    @Transactional
    ThreadView request(@AuthenticationPrincipal UUID account,@PathVariable String role,@Valid @RequestBody Recipient input) {
        profile(account,role);
        Target peer=one(jdbc.query("select account_id,role from role_profiles where role=? and handle=?",
            (rs,n)->new Target(rs.getObject(1,UUID.class),rs.getString(2)),input.role(),input.handle().toLowerCase(Locale.ROOT)));
        if(account.equals(peer.id())) throw error(HttpStatus.BAD_REQUEST,"Cannot message yourself");
        privacy.contact(account,role,peer.id(),peer.role(),true);
        boolean sideA=account.toString().compareTo(peer.id().toString())<0;
        UUID a=sideA?account:peer.id(),b=sideA?peer.id():account;
        String roleA=sideA?role:peer.role(),roleB=sideA?peer.role():role;
        UUID id=UUID.randomUUID();
        int made=jdbc.update("""
            insert into direct_threads(id,account_a,role_a,account_b,role_b,requester_a) values (?,?,?,?,?,?)
            on conflict(account_a,role_a,account_b,role_b) do nothing
            """,id,a,roleA,b,roleB,sideA);
        ThreadRow row=one(jdbc.query("select * from direct_threads where account_a=? and role_a=? and account_b=? and role_b=?",
            MessagingController::mapThread,a,roleA,b,roleB));
        if(made==1) notifyOne(peer.id(),peer.role(),"dm_request",row.id(),null);
        return view(row,account,role);
    }

    @GetMapping("/direct")
    List<ThreadView> threads(@AuthenticationPrincipal UUID account,@PathVariable String role,
        @RequestParam(required=false) UUID after,@RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        profile(account,role);
        String sql="select * from direct_threads where ((account_a=? and role_a=?) or (account_b=? and role_b=?))";
        var rows=after==null?jdbc.query(sql+" order by id limit ?",MessagingController::mapThread,account,role,account,role,limit):
            jdbc.query(sql+" and id>? order by id limit ?",MessagingController::mapThread,account,role,account,role,after,limit);
        return rows.stream().map(t->view(t,account,role)).toList();
    }

    @PostMapping("/direct/{id}/decision")
    @Transactional
    ThreadView decide(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id,@Valid @RequestBody Decision input) {
        ThreadRow row=thread(id,account,role,true);
        if(!row.state().equals("pending") || row.requesterA()==sideA(row,account,role))
            throw error(HttpStatus.FORBIDDEN,"Only the invited profile can decide");
        if(input.accept()) privacy.checkPair(account,sideA(row,account,role)?row.b():row.a());
        jdbc.update("update direct_threads set state=?,updated_at=now() where id=?",input.accept()?"accepted":"declined",id);
        return view(thread(id,account,role,false),account,role);
    }

    @PostMapping("/direct/{id}/messages")
    @Transactional
    @ResponseStatus(HttpStatus.CREATED)
    DirectMessage send(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id,@Valid @RequestBody Text input) {
        ThreadRow row=thread(id,account,role,true);
        requireAccepted(row);
        boolean a=sideA(row,account,role);privacy.checkPair(account,a?row.b():row.a());UUID message=UUID.randomUUID();
        jdbc.update("insert into direct_messages(id,thread_id,sender_a,body) values (?,?,?,?)",message,id,a,input.body().strip());
        jdbc.update("update direct_threads set updated_at=now() where id=?",id);
        notifyOne(a?row.b():row.a(),a?row.roleB():row.roleA(),"direct_message",message,id);
        return one(jdbc.query(directSql()+" where id=?",MessagingController::mapDirect,a,message));
    }

    @GetMapping("/direct/{id}/messages")
    @Transactional
    List<DirectMessage> directMessages(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id,
        @RequestParam(required=false) OffsetDateTime before,@RequestParam(required=false) UUID beforeId,
        @RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        ThreadRow row=thread(id,account,role,false);requireAccepted(row);cursor(before,beforeId);
        boolean a=sideA(row,account,role);
        String sql=directSql()+" where thread_id=?";
        return before==null?jdbc.query(sql+" order by created_at desc,id desc limit ?",MessagingController::mapDirect,a,id,limit):
            jdbc.query(sql+" and (created_at,id)<(?,?) order by created_at desc,id desc limit ?",MessagingController::mapDirect,a,id,before,beforeId,limit);
    }

    @DeleteMapping("/direct/{id}/messages/{message}")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteDirect(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id,@PathVariable UUID message) {
        ThreadRow row=thread(id,account,role,true);requireAccepted(row);
        int changed=jdbc.update("update direct_messages set body='',deleted_at=coalesce(deleted_at,now()) where id=? and thread_id=? and sender_a=?",
            message,id,sideA(row,account,role));
        if(changed==0) throw error(HttpStatus.NOT_FOUND,"Message not found");
    }

    @PostMapping("/groups/{id}/messages")
    @Transactional
    @ResponseStatus(HttpStatus.CREATED)
    GroupMessage sendGroup(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id,@Valid @RequestBody Text input) {
        groupMember(id,account,role);UUID message=UUID.randomUUID();
        jdbc.update("insert into group_messages(id,group_id,sender_account,sender_role,body) values (?,?,?,?,?)",message,id,account,role,input.body().strip());
        jdbc.update("""
            insert into notifications(account_id,profile_role,category,resource_id,context_id)
            select m.account_id,m.profile_role,'group_message',?,m.group_id
            from group_members m left join notification_preferences p
            on p.account_id=m.account_id and p.profile_role=m.profile_role and p.category='group_message'
            where m.group_id=? and m.account_id<>? and not m.muted and coalesce(p.in_app,true)
            """,message,id,account);
        return one(jdbc.query(groupSql()+" where m.id=?",MessagingController::mapGroup,account,role,message));
    }

    @GetMapping("/groups/{id}/messages")
    @Transactional
    List<GroupMessage> groupMessages(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id,
        @RequestParam(required=false) OffsetDateTime before,@RequestParam(required=false) UUID beforeId,
        @RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        groupMember(id,account,role);cursor(before,beforeId);
        String sql=groupSql()+" where m.group_id=?";
        return before==null?jdbc.query(sql+" order by m.created_at desc,m.id desc limit ?",MessagingController::mapGroup,account,role,id,limit):
            jdbc.query(sql+" and (m.created_at,m.id)<(?,?) order by m.created_at desc,m.id desc limit ?",
                MessagingController::mapGroup,account,role,id,before,beforeId,limit);
    }

    @DeleteMapping("/groups/{id}/messages/{message}")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteGroupMessage(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id,@PathVariable UUID message) {
        GroupMember m=groupMember(id,account,role);
        String sql="update group_messages set body='',deleted_at=coalesce(deleted_at,now()) where group_id=? and id=?";
        int changed=m.memberRole().equals("member")?jdbc.update(sql+" and sender_account=? and sender_role=?",id,message,account,role):
            jdbc.update(sql,id,message);
        if(changed==0) throw error(HttpStatus.NOT_FOUND,"Message not found");
        jdbc.update("delete from group_pins where group_id=? and message_id=?",id,message);
    }

    @PutMapping("/groups/{id}/pins/{message}")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void pin(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id,@PathVariable UUID message) {
        requireAdmin(groupMember(id,account,role));
        one(jdbc.query("select id from group_messages where group_id=? and id=? and deleted_at is null",
            (rs,n)->rs.getObject(1,UUID.class),id,message));
        jdbc.update("""
            insert into group_pins(group_id,message_id) values (?,?)
            on conflict(group_id) do update set message_id=excluded.message_id,pinned_at=now()
            """,id,message);
    }

    @GetMapping("/groups/{id}/pin")
    @Transactional
    GroupMessage pinned(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id) {
        groupMember(id,account,role);
        return one(jdbc.query(groupSql()+" join group_pins p2 on p2.message_id=m.id where p2.group_id=? and m.deleted_at is null",
            MessagingController::mapGroup,account,role,id));
    }

    @DeleteMapping("/groups/{id}/pin")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void unpin(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id) {
        requireAdmin(groupMember(id,account,role));
        jdbc.update("delete from group_pins where group_id=?",id);
    }

    @GetMapping("/notifications")
    List<Notice> notices(@AuthenticationPrincipal UUID account,@PathVariable String role,
        @RequestParam(required=false) String category,@RequestParam(defaultValue="false") boolean unreadOnly,
        @RequestParam(required=false) OffsetDateTime before,@RequestParam(required=false) UUID beforeId,
        @RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        profile(account,role);cursor(before,beforeId);
        if(category!=null) category(category);
        String sql="select * from visible_notifications where account_id=? and profile_role=?";
        var args=new java.util.ArrayList<Object>();args.add(account);args.add(role);
        if(category!=null){sql+=" and category=?";args.add(category);}
        if(unreadOnly)sql+=" and read_at is null";
        if(before!=null){sql+=" and (created_at,id)<(?,?)";args.add(before);args.add(beforeId);}
        args.add(limit);
        return jdbc.query(sql+" order by created_at desc,id desc limit ?",MessagingController::mapNotice,args.toArray());
    }

    @GetMapping("/notifications/unread-count")
    Unread unread(@AuthenticationPrincipal UUID account,@PathVariable String role) {
        profile(account,role);
        return new Unread(jdbc.queryForObject("select count(*) from visible_notifications where account_id=? and profile_role=? and read_at is null",
            Long.class,account,role));
    }

    @PutMapping("/notifications/{id}/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void markRead(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id) {
        profile(account,role);
        jdbc.update("update notifications set read_at=coalesce(read_at,now()) where account_id=? and profile_role=? and id=?",account,role,id);
    }

    @PutMapping("/notifications/read-all")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void readAll(@AuthenticationPrincipal UUID account,@PathVariable String role) {
        profile(account,role);
        jdbc.update("update notifications set read_at=now() where account_id=? and profile_role=? and read_at is null",account,role);
    }

    @GetMapping("/notification-preferences")
    List<Preference> preferences(@AuthenticationPrincipal UUID account,@PathVariable String role) {
        profile(account,role);
        return jdbc.query("""
            select c.category,coalesce(p.in_app,true),coalesce(p.email,false)
            from unnest(array['follow','comment','reply','award','vote','mention','group_invite','group_message','dm_request','direct_message','book_update']) c(category)
            left join notification_preferences p on p.category=c.category and p.account_id=? and p.profile_role=?
            order by c.category
            """,(rs,n)->new Preference(rs.getString(1),rs.getBoolean(2),rs.getBoolean(3)),account,role);
    }

    @PutMapping("/notification-preferences/{kind}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void preference(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable String kind,
        @Valid @RequestBody PreferenceInput input) {
        profile(account,role);category(kind);
        jdbc.update("""
            insert into notification_preferences(account_id,profile_role,category,in_app,email) values (?,?,?,?,?)
            on conflict(account_id,profile_role,category) do update set in_app=excluded.in_app,email=excluded.email
            """,account,role,kind,input.inApp(),input.email());
    }

    private ThreadRow thread(UUID id,UUID account,String role,boolean lock) {
        validateRole(role);
        return one(jdbc.query("select * from direct_threads where id=? and ((account_a=? and role_a=?) or (account_b=? and role_b=?))"+(lock?" for update":""),
            MessagingController::mapThread,id,account,role,account,role));
    }
    private ThreadView view(ThreadRow row,UUID account,String role) {
        boolean a=sideA(row,account,role);
        return one(jdbc.query("select role,handle,display_name from role_profiles where account_id=? and role=?",
            (rs,n)->new ThreadView(row.id(),rs.getString(1),rs.getString(2),rs.getString(3),row.state(),row.requesterA()==a,row.updatedAt()),
            a?row.b():row.a(),a?row.roleB():row.roleA()));
    }
    private static boolean sideA(ThreadRow t,UUID account,String role) {return t.a().equals(account)&&t.roleA().equals(role);}
    private static void requireAccepted(ThreadRow row) {if(!row.state().equals("accepted")) throw error(HttpStatus.FORBIDDEN,"Message request not accepted");}
    private GroupMember groupMember(UUID group,UUID account,String role) {
        validateRole(role);
        one(jdbc.query("select id from community_groups where id=? for update",(rs,n)->rs.getObject(1,UUID.class),group));
        return one(jdbc.query("select member_role from group_members where group_id=? and account_id=? and profile_role=?",
            (rs,n)->new GroupMember(rs.getString(1)),group,account,role));
    }
    private static void requireAdmin(GroupMember m) {if(m.memberRole().equals("member")) throw error(HttpStatus.FORBIDDEN,"Admin permission required");}
    private void notifyOne(UUID account,String role,String kind,UUID resource,UUID context) {
        jdbc.update("""
            insert into notifications(account_id,profile_role,category,resource_id,context_id)
            select ?,?,?,?,? where coalesce((select in_app from notification_preferences where account_id=? and profile_role=? and category=?),true)
            """,account,role,kind,resource,context,account,role,kind);
    }
    private void profile(UUID account,String role) {
        validateRole(role);
        if(!Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from role_profiles where account_id=? and role=?)",Boolean.class,account,role)))
            throw error(HttpStatus.FORBIDDEN,"Create this profile first");
    }
    private static String directSql() {
        return "select id,case when deleted_at is null then body end,sender_a=?,deleted_at is not null,created_at from direct_messages";
    }
    private static String groupSql() {
        return """
            select m.id,case when m.deleted_at is null then p.role end,case when m.deleted_at is null then p.handle end,
            case when m.deleted_at is null then p.display_name end,case when m.deleted_at is null then m.body end,
            (m.sender_account=? and m.sender_role=?),m.deleted_at is not null,m.created_at
            from group_messages m join role_profiles p on p.account_id=m.sender_account and p.role=m.sender_role
            """;
    }
    private static ThreadRow mapThread(java.sql.ResultSet rs,int n) throws java.sql.SQLException {
        return new ThreadRow(rs.getObject("id",UUID.class),rs.getObject("account_a",UUID.class),rs.getString("role_a"),
            rs.getObject("account_b",UUID.class),rs.getString("role_b"),rs.getBoolean("requester_a"),rs.getString("state"),rs.getObject("updated_at",OffsetDateTime.class));
    }
    private static DirectMessage mapDirect(java.sql.ResultSet rs,int n) throws java.sql.SQLException {
        return new DirectMessage(rs.getObject(1,UUID.class),rs.getString(2),rs.getBoolean(3),rs.getBoolean(4),rs.getObject(5,OffsetDateTime.class));
    }
    private static GroupMessage mapGroup(java.sql.ResultSet rs,int n) throws java.sql.SQLException {
        return new GroupMessage(rs.getObject(1,UUID.class),rs.getString(2),rs.getString(3),rs.getString(4),rs.getString(5),
            rs.getBoolean(6),rs.getBoolean(7),rs.getObject(8,OffsetDateTime.class));
    }
    private static Notice mapNotice(java.sql.ResultSet rs,int n) throws java.sql.SQLException {
        return new Notice(rs.getObject("id",UUID.class),rs.getString("category"),rs.getObject("resource_id",UUID.class),
            rs.getObject("context_id",UUID.class),rs.getObject("created_at",OffsetDateTime.class),rs.getObject("read_at",OffsetDateTime.class),rs.getString("book_title"),rs.getString("chapter_title"),rs.getString("author_name"));
    }
    private static void cursor(OffsetDateTime before,UUID beforeId) {
        if((before==null)!=(beforeId==null)) throw error(HttpStatus.BAD_REQUEST,"Provide both cursor fields");
    }
    private static void category(String value){if(!CATEGORIES.contains(value)) throw error(HttpStatus.BAD_REQUEST,"Invalid category");}
    private static void validateRole(String role){if(!role.equals("reader")&&!role.equals("writer")) throw error(HttpStatus.BAD_REQUEST,"Invalid role");}
    private static <T> T one(List<T> rows){if(rows.isEmpty()) throw error(HttpStatus.NOT_FOUND,"Not found");return rows.getFirst();}
    private static ResponseStatusException error(HttpStatus status,String reason){return new ResponseStatusException(status,reason);}
}
