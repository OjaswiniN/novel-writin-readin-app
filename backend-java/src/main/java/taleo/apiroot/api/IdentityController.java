package taleo.apiroot.api;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.util.Base64;
import java.util.Locale;
import java.util.UUID;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1")
class IdentityController {
    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwords;
    private final SecureRandom random = new SecureRandom();
    private final String dummyHash;
    private final AuthRateLimiter rateLimiter;
    private final org.springframework.transaction.support.TransactionTemplate tx;

    IdentityController(JdbcTemplate jdbc, PasswordEncoder passwords, AuthRateLimiter rateLimiter,
        org.springframework.transaction.PlatformTransactionManager transactionManager) {
        this.rateLimiter=rateLimiter;
        this.tx=new org.springframework.transaction.support.TransactionTemplate(transactionManager);
        this.jdbc = jdbc;
        this.passwords = passwords;
        this.dummyHash = passwords.encode("not-an-account-password");
    }

    record Credentials(@NotBlank @Pattern(regexp="[a-zA-Z0-9_]{3,32}") String loginName,
                       @NotBlank @Size(min=12,max=72) String password) {}
    record AuthResponse(UUID accountId, String token, OffsetDateTime expiresAt) {}
    record Account(UUID accountId, String loginName) {}
    record Login(UUID id, String passwordHash, String status) {}
    record Profile(String role, String handle, String displayName, String bio) {}
    record ProfileInput(@NotBlank @Pattern(regexp="[a-zA-Z0-9_]{3,32}") String handle,
                        @NotBlank @Size(max=80) String displayName,
                        @NotNull @Size(max=1000) String bio) {}

    @PostMapping("/auth/register")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    AuthResponse register(@Valid @RequestBody Credentials body) {
        validatePassword(body.password());
        UUID id = UUID.randomUUID();
        try {
            jdbc.update("insert into accounts(id,login_name,password_hash) values (?,?,?)",
                id, normalize(body.loginName()), passwords.encode(body.password()));
        } catch (DuplicateKeyException ex) { throw error(HttpStatus.CONFLICT,"Login name unavailable"); }
        return issueSession(id);
    }

    @PostMapping("/auth/login")
    AuthResponse login(@Valid @RequestBody Credentials body,jakarta.servlet.http.HttpServletRequest request) {
        return authenticate(body,request,false);
    }

    @PostMapping("/auth/reactivate")
    AuthResponse reactivate(@Valid @RequestBody Credentials body,jakarta.servlet.http.HttpServletRequest request) {
        return authenticate(body,request,true);
    }

    private AuthResponse authenticate(Credentials body,jakarta.servlet.http.HttpServletRequest request,boolean reactivate) {
        validatePassword(body.password());
        if(!rateLimiter.allow(request.getRemoteAddr(),normalize(body.loginName())))
            throw error(HttpStatus.TOO_MANY_REQUESTS,"Too many attempts; try again later");
        return tx.execute(status -> {
            var found=jdbc.query("select id,password_hash,status from accounts where login_name=? for update",
                (rs,n)->new Login(rs.getObject(1,UUID.class),rs.getString(2),rs.getString(3)),normalize(body.loginName()));
            Login login=found.isEmpty()?null:found.getFirst();
            String hash=login==null||login.passwordHash()==null?dummyHash:login.passwordHash();
            if(!passwords.matches(body.password(),hash)||login==null||login.passwordHash()==null)
                throw error(HttpStatus.UNAUTHORIZED,"Invalid credentials");
            if(reactivate) {
                if(!login.status().equals("deactivated")) throw error(HttpStatus.CONFLICT,"Account is not deactivated");
                jdbc.update("update accounts set status='active' where id=?",login.id());
            } else if(!login.status().equals("active")) throw error(HttpStatus.UNAUTHORIZED,"Invalid credentials");
            return issueSession(login.id());
        });
    }

    @PostMapping("/auth/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void logout(@AuthenticationPrincipal UUID id, @RequestHeader("Authorization") String auth) {
        jdbc.update("delete from sessions where account_id=? and token_hash=?",
            id, SecurityConfig.hashToken(auth.substring(7)));
    }

    @GetMapping("/account")
    Account account(@AuthenticationPrincipal UUID id) {
        return jdbc.queryForObject("select id,login_name from accounts where id=?",
            (rs,n) -> new Account(rs.getObject(1,UUID.class),rs.getString(2)), id);
    }

    @GetMapping("/profiles/{role}")
    Profile profile(@AuthenticationPrincipal UUID id,@PathVariable String role) {
        validateRole(role);
        var profiles = jdbc.query("select role,handle,display_name,bio from role_profiles where account_id=? and role=?",
            (rs,n) -> new Profile(rs.getString(1),rs.getString(2),rs.getString(3),rs.getString(4)), id,role);
        if (profiles.isEmpty()) throw error(HttpStatus.NOT_FOUND,"Profile not created");
        return profiles.getFirst();
    }

    @PutMapping("/profiles/{role}")
    @Transactional
    Profile saveProfile(@AuthenticationPrincipal UUID id,@PathVariable String role,
                        @Valid @RequestBody ProfileInput input) {
        validateRole(role);
        var profile = new Profile(role,normalize(input.handle()),input.displayName().strip(),input.bio());
        try {
            jdbc.update("""
                insert into role_profiles(account_id,role,handle,display_name,bio) values (?,?,?,?,?)
                on conflict (account_id,role) do update set handle=excluded.handle,
                    display_name=excluded.display_name,bio=excluded.bio
                """,id,role,profile.handle(),profile.displayName(),profile.bio());
        } catch (DuplicateKeyException ex) { throw error(HttpStatus.CONFLICT,"Handle unavailable"); }
        return profile;
    }

    private AuthResponse issueSession(UUID id) {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        OffsetDateTime expiry = OffsetDateTime.now(java.time.ZoneOffset.UTC).plusDays(7);
        jdbc.update("insert into sessions(token_hash,account_id,expires_at) values (?,?,?)",
            SecurityConfig.hashToken(token),id,expiry);
        return new AuthResponse(id,token,expiry);
    }

    private static void validateRole(String role) {
        if (!role.equals("reader") && !role.equals("writer"))
            throw error(HttpStatus.BAD_REQUEST,"Invalid profile role");
    }

    private static void validatePassword(String password) {
        if (password.getBytes(StandardCharsets.UTF_8).length > 72)
            throw error(HttpStatus.BAD_REQUEST,"Password exceeds 72 UTF-8 bytes");
    }

    private static String normalize(String value) { return value.toLowerCase(Locale.ROOT); }
    private static ResponseStatusException error(HttpStatus status,String reason) {
        return new ResponseStatusException(status,reason);
    }
}
