package taleo.apiroot.api;

import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.List;
import java.time.OffsetDateTime;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/account")
class AccountManagementController {
    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwords;
    private final AuthRateLimiter rateLimiter;
    AccountManagementController(JdbcTemplate jdbc,PasswordEncoder passwords,AuthRateLimiter rateLimiter){this.jdbc=jdbc;this.passwords=passwords;this.rateLimiter=rateLimiter;}
    record PasswordChange(@NotBlank @Size(max=72) String currentPassword,@NotBlank @Size(min=12,max=72) String newPassword) {}
    record PasswordConfirm(@NotBlank @Size(max=72) String password) {}
    record DeleteConfirm(@NotBlank @Size(max=72) String password,@NotBlank @Pattern(regexp="DELETE") String confirmation) {}
    record Feedback(@NotBlank @Size(max=4000) String message) {}
    record SessionInfo(UUID id,OffsetDateTime createdAt,OffsetDateTime expiresAt,boolean current) {}

    @GetMapping("/sessions")
    List<SessionInfo> sessions(@AuthenticationPrincipal UUID account,@RequestHeader("Authorization") String auth,
        @RequestParam(required=false) UUID after,@RequestParam(defaultValue="50") @Min(1) @Max(100) int limit) {
        String hash=SecurityConfig.hashToken(auth.substring(7));
        String sql="select session_id,created_at,expires_at,(token_hash=?) from sessions where account_id=? and expires_at>now()";
        org.springframework.jdbc.core.RowMapper<SessionInfo> mapper=(rs,n)->new SessionInfo(rs.getObject(1,UUID.class),rs.getObject(2,OffsetDateTime.class),rs.getObject(3,OffsetDateTime.class),rs.getBoolean(4));
        return after==null?jdbc.query(sql+" order by session_id limit ?",mapper,hash,account,limit):jdbc.query(sql+" and session_id>? order by session_id limit ?",mapper,hash,account,after,limit);
    }
    @DeleteMapping("/sessions/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void revokeSession(@AuthenticationPrincipal UUID account,@PathVariable UUID id) {
        jdbc.update("delete from sessions where account_id=? and session_id=?",account,id);
    }

    @PostMapping("/password")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changePassword(@AuthenticationPrincipal UUID account,@Valid @RequestBody PasswordChange input,HttpServletRequest request) {
        checkAttempt(account,request);verify(account,input.currentPassword());
        validateBytes(input.newPassword());
        jdbc.update("update accounts set password_hash=? where id=?",passwords.encode(input.newPassword()),account);
        revoke(account);
    }
    @PostMapping("/logout-all")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void logoutAll(@AuthenticationPrincipal UUID account) {
        jdbc.queryForObject("select id from accounts where id=? for update",UUID.class,account);
        revoke(account);
    }
    @PostMapping("/deactivate")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deactivate(@AuthenticationPrincipal UUID account,@Valid @RequestBody PasswordConfirm input,HttpServletRequest request) {
        checkAttempt(account,request);verify(account,input.password());
        jdbc.update("update accounts set status='deactivated' where id=?",account);
        revoke(account);
    }
    @PostMapping("/delete")
    @Transactional
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@AuthenticationPrincipal UUID account,@Valid @RequestBody DeleteConfirm input,HttpServletRequest request) {
        checkAttempt(account,request);verify(account,input.password());
        // Avoid orphaned groups and accidental loss of other members' conversations.
        if(Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from group_members where account_id=? and member_role='owner')",Boolean.class,account)))
            throw error(HttpStatus.CONFLICT,"Transfer or delete owned groups before deleting account");
        jdbc.update("delete from accounts where id=?",account);
    }
    @PostMapping("/feedback")
    @ResponseStatus(HttpStatus.CREATED)
    void feedback(@AuthenticationPrincipal UUID account,@Valid @RequestBody Feedback input) {
        jdbc.update("insert into user_feedback(id,account_id,message) values (?,?,?)",UUID.randomUUID(),account,input.message().strip());
    }
    private void checkAttempt(UUID account,HttpServletRequest request) {
        if(!rateLimiter.allow(request.getRemoteAddr(),"account-confirm:"+account))
            throw error(HttpStatus.TOO_MANY_REQUESTS,"Too many confirmation attempts; try again later");
    }
    private void verify(UUID account,String password) {
        validateBytes(password);
        var hashes=jdbc.query("select password_hash from accounts where id=? and status='active' for update",(rs,n)->rs.getString(1),account);
        if(hashes.isEmpty()||hashes.getFirst()==null||!passwords.matches(password,hashes.getFirst()))
            throw error(HttpStatus.UNAUTHORIZED,"Invalid credentials");
    }
    private void revoke(UUID account){jdbc.update("delete from sessions where account_id=?",account);}
    private static void validateBytes(String password){
        if(password.getBytes(StandardCharsets.UTF_8).length>72)throw error(HttpStatus.BAD_REQUEST,"Password exceeds 72 UTF-8 bytes");
    }
    private static ResponseStatusException error(HttpStatus status,String reason){return new ResponseStatusException(status,reason);}
}
