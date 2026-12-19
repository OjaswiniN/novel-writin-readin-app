package taleo.apiroot.api;

import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

@Component
class PrivacyRules {
    private final JdbcTemplate jdbc;
    PrivacyRules(JdbcTemplate jdbc){this.jdbc=jdbc;}
    void checkPair(UUID actor,UUID target) {
        if(!Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from accounts where id=? and status='active')",Boolean.class,target))
            || Boolean.TRUE.equals(jdbc.queryForObject("""
                select exists(select 1 from account_blocks where (blocker=? and blocked=?) or (blocker=? and blocked=?))
                """,Boolean.class,actor,target,target,actor)))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Interaction unavailable");
    }
    void contact(UUID actor,String actorRole,UUID target,String targetRole,boolean dm) {
        checkPair(actor,target);
        String column=dm?"dm_policy":"invite_policy";
        String policy=jdbc.queryForObject("select coalesce((select "+column+" from profile_permissions where account_id=? and profile_role=?),'everyone')",
            String.class,target,targetRole);
        if("nobody".equals(policy)||("following".equals(policy)&&!Boolean.TRUE.equals(jdbc.queryForObject("""
            select exists(select 1 from profile_follows where follower_account=? and follower_role=? and target_account=? and target_role=?)
            """,Boolean.class,target,targetRole,actor,actorRole))))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Interaction unavailable");
    }
}
