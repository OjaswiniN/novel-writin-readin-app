package taleo.apiroot.api;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
class AuthRateLimiter {
    private final JdbcTemplate jdbc;
    AuthRateLimiter(JdbcTemplate jdbc) {this.jdbc=jdbc;}

    // Commit counters independently of authentication failure.
    @Transactional(propagation=Propagation.REQUIRES_NEW)
    boolean allow(String remoteAddress,String loginName) {
        int ip=increment(SecurityConfig.hashToken("auth-ip:"+remoteAddress));
        int pair=increment(SecurityConfig.hashToken("auth-pair:"+remoteAddress+":"+loginName));
        return ip<=100 && pair<=10;
    }
    private int increment(String hash) {
        return jdbc.queryForObject("""
            insert into auth_attempts(key_hash,window_number,attempts)
            values (?,floor(extract(epoch from now())/900)::bigint,1)
            on conflict(key_hash,window_number) do update set attempts=auth_attempts.attempts+1
            returning attempts
            """,Integer.class,hash);
    }
}
