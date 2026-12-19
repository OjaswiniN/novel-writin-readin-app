package taleo.apiroot.api;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.filter.OncePerRequestFilter;

@Configuration
class SecurityConfig {
    @Bean PasswordEncoder passwordEncoder() { return new BCryptPasswordEncoder(12); }

    @Bean SecurityFilterChain security(HttpSecurity http, JdbcTemplate jdbc) throws Exception {
        return http.cors(org.springframework.security.config.Customizer.withDefaults()).csrf(csrf -> csrf.disable())
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .requestCache(c -> c.disable())
            .formLogin(f -> f.disable()).httpBasic(b -> b.disable()).logout(l -> l.disable())
            .exceptionHandling(e -> e.authenticationEntryPoint((req,res,ex) -> res.sendError(401)))
            .authorizeHttpRequests(a -> a
                .requestMatchers("/actuator/health", "/error").permitAll()
                .requestMatchers(org.springframework.http.HttpMethod.POST,
                    "/api/v1/auth/register", "/api/v1/auth/login", "/api/v1/auth/reactivate").permitAll()
                .requestMatchers("/api/v1/admin/**").hasAnyRole("ADMIN","MODERATOR")
                .anyRequest().authenticated())
            .addFilterBefore(new SessionFilter(jdbc), UsernamePasswordAuthenticationFilter.class)
            .build();
    }

    @Bean org.springframework.web.cors.CorsConfigurationSource corsConfigurationSource(
        @org.springframework.beans.factory.annotation.Value("${taleo.cors.allowed-origins:}") String origins) {
        var config=new org.springframework.web.cors.CorsConfiguration();
        config.setAllowedOrigins(java.util.Arrays.stream(origins.split(",")).map(String::strip).filter(s->!s.isEmpty()&&!s.contains("*")).toList());
        config.setAllowedMethods(List.of("GET","POST","PUT","DELETE","OPTIONS"));
        config.setAllowedHeaders(List.of("Authorization","Content-Type","Accept"));
        config.setAllowCredentials(false);
        var source=new org.springframework.web.cors.UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/v1/**",config);
        return source;
    }

    static String hashToken(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                .digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }

    record SessionPrincipal(UUID account,String staffRole) {}

    static final class SessionFilter extends OncePerRequestFilter {
        private final JdbcTemplate jdbc;
        SessionFilter(JdbcTemplate jdbc) { this.jdbc = jdbc; }

        @Override protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res,
                FilterChain chain) throws ServletException, IOException {
            String auth = req.getHeader("Authorization");
            if (auth != null && auth.matches("Bearer [A-Za-z0-9_-]{43}")) {
                var ids = jdbc.query("select s.account_id,st.staff_role from sessions s join accounts a on a.id=s.account_id left join admin_staff st on st.account_id=a.id where s.token_hash=? and s.expires_at > now() and a.status='active'",
                    (rs,n) -> new SessionPrincipal(rs.getObject(1, UUID.class),rs.getString(2)), hashToken(auth.substring(7)));
                if (!ids.isEmpty()) {
                    var context = SecurityContextHolder.createEmptyContext();
                    var session=ids.getFirst();
                    List<org.springframework.security.core.GrantedAuthority> authorities=session.staffRole()==null?List.of():
                        List.of(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_"+session.staffRole().toUpperCase(java.util.Locale.ROOT)));
                    context.setAuthentication(new UsernamePasswordAuthenticationToken(session.account(), null, authorities));
                    SecurityContextHolder.setContext(context);
                }
            }
            chain.doFilter(req,res);
        }
    }
}
