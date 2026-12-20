package taleo.apiroot.api;

import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/community/{role}/groups")
class CommunityGroupController {
    private final JdbcTemplate jdbc;
    private final PrivacyRules privacy;
    private final boolean creationEnabled;
    private final SecureRandom random=new SecureRandom();
    CommunityGroupController(JdbcTemplate jdbc,PrivacyRules privacy,@Value("${taleo.community.creation-enabled:false}") boolean creationEnabled) {
        this.jdbc=jdbc;this.privacy=privacy;this.creationEnabled=creationEnabled;
    }
    record GroupInput(@NotBlank @Size(max=100) String name,@NotNull @Size(max=1000) String description,
        @NotBlank @Pattern(regexp="public|private") String visibility,@NotNull Boolean approvalRequired,@NotNull Boolean memberInvites) {}
    record Group(UUID id,String name,String description,String visibility,boolean approvalRequired,boolean memberInvites) {}
    record Membership(UUID id,String memberRole,boolean muted) {}
    record Member(UUID id,String profileRole,String handle,String displayName,String memberRole) {}
    record InvitationInput(@NotBlank @Pattern(regexp="reader|writer") String profileRole,
        @NotBlank @Pattern(regexp="[a-zA-Z0-9_]{3,32}") String handle) {}
    record Invitation(UUID id,UUID groupId,String groupName,OffsetDateTime expiresAt) {}
    record InviteLink(String token,OffsetDateTime expiresAt) {}
    record JoinStatus(String status) {}
    record JoinRequest(UUID id,String profileRole,String handle,String displayName,OffsetDateTime requestedAt) {}
    record MemberRoleInput(@NotBlank @Pattern(regexp="admin|member") String memberRole) {}
    record MuteInput(@NotNull Boolean muted) {}
    record Target(UUID account,String role) {}

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    Group create(@AuthenticationPrincipal UUID account,@PathVariable String role,@Valid @RequestBody GroupInput input) {
        profile(account,role);
        // Development feature flag until premium entitlement checks exist.
        if(!creationEnabled) throw error(HttpStatus.FORBIDDEN,"Group creation is not enabled");
        jdbc.queryForObject("select id from accounts where id=? for update",UUID.class,account);
        if(jdbc.queryForObject("select count(*) from group_members where account_id=? and member_role='owner'",Long.class,account)>=5)
            throw error(HttpStatus.CONFLICT,"Group ownership limit reached");
        UUID id=UUID.randomUUID();
        jdbc.update("insert into community_groups(id,name,description,visibility,approval_required,member_invites) values (?,?,?,?,?,?)",
            id,input.name().strip(),input.description(),input.visibility(),input.approvalRequired(),input.memberInvites());
        insertMember(id,new Target(account,role),"owner");
        return group(id,false);
    }

    @GetMapping
    List<Group> myGroups(@AuthenticationPrincipal UUID account,@PathVariable String role,
        @RequestParam(required=false) UUID after,@RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        profile(account,role);
        String sql="select g.* from community_groups g join group_members m on m.group_id=g.id where m.account_id=? and m.profile_role=?";
        return after==null ? jdbc.query(sql+" order by g.id limit ?",CommunityGroupController::mapGroup,account,role,limit):
            jdbc.query(sql+" and g.id>? order by g.id limit ?",CommunityGroupController::mapGroup,account,role,after,limit);
    }

    @GetMapping("/discover")
    List<Group> discover(@PathVariable String role,@RequestParam(required=false) UUID after,
        @RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        validateRole(role);
        String sql="select * from community_groups where visibility='public'";
        return after==null ? jdbc.query(sql+" order by id limit ?",CommunityGroupController::mapGroup,limit):
            jdbc.query(sql+" and id>? order by id limit ?",CommunityGroupController::mapGroup,after,limit);
    }

    @GetMapping("/{id}")
    Group details(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id) {
        Group g=group(id,false);
        if(g.visibility().equals("private")) member(id,account,role);
        else validateRole(role);
        return g;
    }

    @PutMapping("/{id}")
    @Transactional
    Group edit(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id,@Valid @RequestBody GroupInput input) {
        group(id,true);
        admin(id,account,role);
        jdbc.update("update community_groups set name=?,description=?,visibility=?,approval_required=?,member_invites=? where id=?",
            input.name().strip(),input.description(),input.visibility(),input.approvalRequired(),input.memberInvites(),id);
        return group(id,false);
    }

    @DeleteMapping("/{id}")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id) {
        group(id,true);owner(id,account,role);
        jdbc.update("delete from community_groups where id=?",id);
    }

    @GetMapping("/{id}/membership")
    Membership myMembership(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id) {
        return member(id,account,role);
    }

    record Capabilities(boolean creationEnabled) {}
    @GetMapping("/capabilities")
    Capabilities capabilities(@AuthenticationPrincipal UUID account,@PathVariable String role) {
        profile(account,role);return new Capabilities(creationEnabled);
    }

    @GetMapping("/{id}/members")
    @Transactional
    List<Member> members(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id,
        @RequestParam(required=false) UUID after,@RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        group(id,true);member(id,account,role);
        String sql="""
            select m.id,m.profile_role,p.handle,p.display_name,m.member_role from group_members m
            join role_profiles p on p.account_id=m.account_id and p.role=m.profile_role where m.group_id=?
            """;
        org.springframework.jdbc.core.RowMapper<Member> mapper=(rs,n)->new Member(rs.getObject(1,UUID.class),rs.getString(2),
            rs.getString(3),rs.getString(4),rs.getString(5));
        return after==null ? jdbc.query(sql+" order by m.id limit ?",mapper,id,limit):
            jdbc.query(sql+" and m.id>? order by m.id limit ?",mapper,id,after,limit);
    }

    @PutMapping("/{id}/members/{memberId}/role")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changeRole(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id,
        @PathVariable UUID memberId,@Valid @RequestBody MemberRoleInput input) {
        group(id,true);owner(id,account,role);
        Membership target=memberById(id,memberId);
        if(target.memberRole().equals("owner")) throw error(HttpStatus.CONFLICT,"Owner role cannot be changed");
        jdbc.update("update group_members set member_role=? where group_id=? and id=?",input.memberRole(),id,memberId);
    }

    @DeleteMapping("/{id}/members/{memberId}")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void remove(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id,@PathVariable UUID memberId) {
        group(id,true);
        Membership actor=admin(id,account,role),target=memberById(id,memberId);
        if(target.memberRole().equals("owner") || (target.memberRole().equals("admin") && !actor.memberRole().equals("owner")))
            throw error(HttpStatus.FORBIDDEN,"Cannot remove this member");
        jdbc.update("delete from group_members where group_id=? and id=?",id,memberId);
    }

    @PostMapping("/{id}/leave")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void leave(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id) {
        group(id,true);
        Membership m=member(id,account,role);
        if(m.memberRole().equals("owner")) throw error(HttpStatus.CONFLICT,"Owner must transfer ownership or delete group");
        jdbc.update("delete from group_members where id=?",m.id());
    }

    @PostMapping("/{id}/transfer/{memberId}")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void transfer(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id,@PathVariable UUID memberId) {
        group(id,true);
        Membership actor=owner(id,account,role),target=memberById(id,memberId);
        if(actor.id().equals(target.id())) return;
        jdbc.update("update group_members set member_role='admin' where id=?",actor.id());
        jdbc.update("update group_members set member_role='owner' where id=?",target.id());
    }

    @PutMapping("/{id}/mute")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void mute(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id,@Valid @RequestBody MuteInput input) {
        group(id,true);Membership m=member(id,account,role);
        jdbc.update("update group_members set muted=? where id=?",input.muted(),m.id());
    }

    @PostMapping("/{id}/invitations")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void invite(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id,
        @Valid @RequestBody InvitationInput input) {
        Group g=group(id,true);Membership actor=member(id,account,role);
        if(!g.memberInvites() && actor.memberRole().equals("member")) throw error(HttpStatus.FORBIDDEN,"Invites restricted to admins");
        Target target=one(jdbc.query("select account_id,role from role_profiles where role=? and handle=?",
            (rs,n)->new Target(rs.getObject(1,UUID.class),rs.getString(2)),input.profileRole(),input.handle().toLowerCase(Locale.ROOT)));
        if(isMember(id,target)) return;
        privacy.contact(account,role,target.account(),target.role(),false);
        jdbc.update("delete from group_invitations where group_id=? and expires_at<=now()",id);
        if(jdbc.queryForObject("select count(*) from group_invitations where group_id=?",Long.class,id)>=200)
            throw error(HttpStatus.CONFLICT,"Too many pending invitations");
        UUID invitationId=UUID.randomUUID();
        jdbc.update("""
            insert into group_invitations(id,group_id,account_id,profile_role,expires_at) values (?,?,?,?,now()+interval '7 days')
            on conflict(group_id,account_id,profile_role) do update set expires_at=excluded.expires_at
            """,invitationId,id,target.account(),target.role());
        // Only a newly inserted invitation emits a notice; extending one does not spam recipients.
        jdbc.update("""
            insert into notifications(account_id,profile_role,category,resource_id,context_id)
            select i.account_id,i.profile_role,'group_invite',i.id,i.group_id from group_invitations i
            where i.id=? and coalesce((select in_app from notification_preferences p
               where p.account_id=i.account_id and p.profile_role=i.profile_role and p.category='group_invite'),true)
            """,invitationId);
    }

    @GetMapping("/invitations")
    List<Invitation> invitations(@AuthenticationPrincipal UUID account,@PathVariable String role,
        @RequestParam(required=false) UUID after,@RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        profile(account,role);
        String sql="""
            select i.id,i.group_id,g.name,i.expires_at from group_invitations i join community_groups g on g.id=i.group_id
            where i.account_id=? and i.profile_role=? and i.expires_at>now()
            """;
        org.springframework.jdbc.core.RowMapper<Invitation> mapper=(rs,n)->new Invitation(rs.getObject(1,UUID.class),rs.getObject(2,UUID.class),
            rs.getString(3),rs.getObject(4,OffsetDateTime.class));
        return after==null?jdbc.query(sql+" order by i.id limit ?",mapper,account,role,limit):
            jdbc.query(sql+" and i.id>? order by i.id limit ?",mapper,account,role,after,limit);
    }

    @PostMapping("/{id}/invitations/accept")
    @Transactional
    JoinStatus accept(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id) {
        group(id,true);profile(account,role);
        one(jdbc.query("select i.id from group_invitations i where group_id=? and account_id=? and profile_role=? and expires_at>now()",
            (rs,n)->rs.getObject(1,UUID.class),id,account,role));
        // Member-generated invitations still respect the group's approval policy.
        Group g=group(id,false);
        JoinStatus result=join(g,new Target(account,role),true);
        deleteInvitation(id,account,role);
        return result;
    }

    @DeleteMapping("/{id}/invitations/me")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void decline(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id) {
        validateRole(role);deleteInvitation(id,account,role);
    }

    @PostMapping("/{id}/invite-link")
    @Transactional
    InviteLink newLink(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id) {
        group(id,true);admin(id,account,role);
        byte[] bytes=new byte[32];random.nextBytes(bytes);
        String token=Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        OffsetDateTime expiry=OffsetDateTime.now(java.time.ZoneOffset.UTC).plusDays(7);
        jdbc.update("""
            insert into group_invite_links(group_id,token_hash,expires_at) values (?,?,?)
            on conflict(group_id) do update set token_hash=excluded.token_hash,expires_at=excluded.expires_at
            """,id,SecurityConfig.hashToken(token),expiry);
        return new InviteLink(token,expiry);
    }

    @DeleteMapping("/{id}/invite-link")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void revokeLink(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id) {
        group(id,true);admin(id,account,role);
        jdbc.update("delete from group_invite_links where group_id=?",id);
    }

    record LinkInput(@NotBlank @Pattern(regexp="[A-Za-z0-9_-]{43}") String token) {}
    @PostMapping("/join-link")
    @Transactional
    JoinStatus joinLink(@AuthenticationPrincipal UUID account,@PathVariable String role,@Valid @RequestBody LinkInput input) {
        profile(account,role);
        String hash=SecurityConfig.hashToken(input.token());
        UUID id=one(jdbc.query("select group_id from group_invite_links where token_hash=? and expires_at>now()",
            (rs,n)->rs.getObject(1,UUID.class),hash));
        Group g=group(id,true);
        one(jdbc.query("select group_id from group_invite_links where group_id=? and token_hash=? and expires_at>now()",
            (rs,n)->rs.getObject(1,UUID.class),id,hash));
        return join(g,new Target(account,role),true);
    }

    @PostMapping("/{id}/join")
    @Transactional
    JoinStatus joinPublic(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id) {
        profile(account,role);Group g=group(id,true);
        if(!g.visibility().equals("public")) throw error(HttpStatus.NOT_FOUND,"Group not found");
        return join(g,new Target(account,role),true);
    }

    @GetMapping("/{id}/requests")
    @Transactional
    List<JoinRequest> requests(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id,
        @RequestParam(required=false) UUID after,@RequestParam(defaultValue="30") @Min(1) @Max(100) int limit) {
        group(id,true);admin(id,account,role);
        String sql="""
            select r.id,r.profile_role,p.handle,p.display_name,r.requested_at from group_join_requests r
            join role_profiles p on p.account_id=r.account_id and p.role=r.profile_role where r.group_id=?
            """;
        org.springframework.jdbc.core.RowMapper<JoinRequest> mapper=(rs,n)->new JoinRequest(rs.getObject(1,UUID.class),
            rs.getString(2),rs.getString(3),rs.getString(4),rs.getObject(5,OffsetDateTime.class));
        return after==null?jdbc.query(sql+" order by r.id limit ?",mapper,id,limit):
            jdbc.query(sql+" and r.id>? order by r.id limit ?",mapper,id,after,limit);
    }

    @PostMapping("/{id}/requests/{requestId}/approve")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void approve(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id,@PathVariable UUID requestId) {
        Group g=group(id,true);admin(id,account,role);
        Target target=one(jdbc.query("select account_id,profile_role from group_join_requests where group_id=? and id=?",
            (rs,n)->new Target(rs.getObject(1,UUID.class),rs.getString(2)),id,requestId));
        join(g,target,false);
    }

    @DeleteMapping("/{id}/requests/{requestId}")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void reject(@AuthenticationPrincipal UUID account,@PathVariable String role,@PathVariable UUID id,@PathVariable UUID requestId) {
        group(id,true);admin(id,account,role);
        jdbc.update("delete from group_join_requests where group_id=? and id=?",id,requestId);
    }

    private JoinStatus join(Group g,Target t,boolean enforceApproval) {
        if(isMember(g.id(),t)) return new JoinStatus("joined");
        if(enforceApproval && g.approvalRequired()) {
            if(Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from group_join_requests where group_id=? and account_id=? and profile_role=?)",Boolean.class,g.id(),t.account(),t.role())))
                return new JoinStatus("pending");
            if(jdbc.queryForObject("select count(*) from group_join_requests where group_id=?",Long.class,g.id())>=200)
                throw error(HttpStatus.CONFLICT,"Too many pending requests");
            jdbc.update("insert into group_join_requests(id,group_id,account_id,profile_role) values (?,?,?,?)",
                UUID.randomUUID(),g.id(),t.account(),t.role());
            return new JoinStatus("pending");
        }
        insertMember(g.id(),t,"member");
        jdbc.update("delete from group_join_requests where group_id=? and account_id=? and profile_role=?",g.id(),t.account(),t.role());
        deleteInvitation(g.id(),t.account(),t.role());
        return new JoinStatus("joined");
    }
    private void insertMember(UUID id,Target t,String role) {
        if(jdbc.queryForObject("select count(*) from group_members where group_id=?",Long.class,id)>=200)
            throw error(HttpStatus.CONFLICT,"Group member limit reached");
        jdbc.update("insert into group_members(id,group_id,account_id,profile_role,member_role) values (?,?,?,?,?)",
            UUID.randomUUID(),id,t.account(),t.role(),role);
    }
    private void deleteInvitation(UUID id,UUID account,String role) {
        jdbc.update("delete from group_invitations where group_id=? and account_id=? and profile_role=?",id,account,role);
    }
    private boolean isMember(UUID id,Target t) {
        return Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from group_members where group_id=? and account_id=? and profile_role=?)",
            Boolean.class,id,t.account(),t.role()));
    }
    private Group group(UUID id,boolean lock) {
        return one(jdbc.query("select * from community_groups where id=?"+(lock?" for update":""),CommunityGroupController::mapGroup,id));
    }
    private void profile(UUID account,String role) {
        validateRole(role);
        if(!Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from role_profiles where account_id=? and role=?)",Boolean.class,account,role)))
            throw error(HttpStatus.FORBIDDEN,"Create this profile first");
    }
    private Membership member(UUID id,UUID account,String role) {
        validateRole(role);
        return one(jdbc.query("select id,member_role,muted from group_members where group_id=? and account_id=? and profile_role=?",
            CommunityGroupController::mapMembership,id,account,role));
    }
    private Membership memberById(UUID group,UUID id) {
        return one(jdbc.query("select id,member_role,muted from group_members where group_id=? and id=?",
            CommunityGroupController::mapMembership,group,id));
    }
    private Membership admin(UUID id,UUID account,String role) {
        Membership m=member(id,account,role);
        if(m.memberRole().equals("member")) throw error(HttpStatus.FORBIDDEN,"Admin permission required");
        return m;
    }
    private Membership owner(UUID id,UUID account,String role) {
        Membership m=member(id,account,role);
        if(!m.memberRole().equals("owner")) throw error(HttpStatus.FORBIDDEN,"Owner permission required");
        return m;
    }
    private static Group mapGroup(java.sql.ResultSet rs,int n) throws java.sql.SQLException {
        return new Group(rs.getObject("id",UUID.class),rs.getString("name"),rs.getString("description"),
            rs.getString("visibility"),rs.getBoolean("approval_required"),rs.getBoolean("member_invites"));
    }
    private static Membership mapMembership(java.sql.ResultSet rs,int n) throws java.sql.SQLException {
        return new Membership(rs.getObject(1,UUID.class),rs.getString(2),rs.getBoolean(3));
    }
    private static void validateRole(String role) {
        if(!role.equals("reader")&&!role.equals("writer")) throw error(HttpStatus.BAD_REQUEST,"Invalid profile role");
    }
    private static <T> T one(List<T> rows) {
        if(rows.isEmpty()) throw error(HttpStatus.NOT_FOUND,"Not found");
        return rows.getFirst();
    }
    private static ResponseStatusException error(HttpStatus status,String reason) {return new ResponseStatusException(status,reason);}
}
