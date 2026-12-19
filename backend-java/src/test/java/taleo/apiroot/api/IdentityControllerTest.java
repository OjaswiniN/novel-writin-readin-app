package taleo.apiroot.api;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class IdentityControllerTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;

    private String register(String name) throws Exception {
        var reply = mvc.perform(post("/api/v1/auth/register").contentType("application/json")
            .content(credentials(name,"correct-horse-battery")))
            .andExpect(status().isCreated()).andReturn();
        return json.readTree(reply.getResponse().getContentAsString()).get("token").asText();
    }

    private String credentials(String name,String password) throws Exception {
        return json.writeValueAsString(java.util.Map.of("loginName",name,"password",password));
    }

    private String newName() { return "user_" + UUID.randomUUID().toString().replace("-","").substring(0,20); }

    @Test void accountsProfilesAndSessionsAreIsolated() throws Exception {
        String name = newName(), token = register(name), other = register(newName());
        String auth = "Bearer " + token;
        mvc.perform(get("/api/v1/account")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/account").header("Authorization",auth))
            .andExpect(status().isOk()).andExpect(jsonPath("$.loginName").value(name));
        String suffix = name.substring(5);
        mvc.perform(put("/api/v1/profiles/reader").header("Authorization",auth)
            .contentType("application/json").content("""
                {"handle":"read_%s","displayName":"Reader Name","bio":"Reading"}
                """.formatted(suffix))).andExpect(status().isOk());
        mvc.perform(put("/api/v1/profiles/writer").header("Authorization",auth)
            .contentType("application/json").content("""
                {"handle":"write_%s","displayName":"Writer Name","bio":"Writing"}
                """.formatted(suffix))).andExpect(status().isOk());
        mvc.perform(get("/api/v1/profiles/reader").header("Authorization",auth))
            .andExpect(status().isOk()).andExpect(jsonPath("$.displayName").value("Reader Name"));
        mvc.perform(get("/api/v1/profiles/writer").header("Authorization",auth))
            .andExpect(status().isOk()).andExpect(jsonPath("$.displayName").value("Writer Name"));
        mvc.perform(get("/api/v1/profiles/reader").header("Authorization","Bearer "+other))
            .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/profiles/admin").header("Authorization",auth))
            .andExpect(status().isBadRequest());
        assertEquals(0, jdbc.queryForObject("select count(*) from sessions where token_hash=?", Integer.class, token));
        assertEquals(1, jdbc.queryForObject("select count(*) from sessions where token_hash=?", Integer.class,
            SecurityConfig.hashToken(token)));
        assertNotEquals("correct-horse-battery",jdbc.queryForObject("select password_hash from accounts where login_name=?",
            String.class,name));
        mvc.perform(post("/api/v1/auth/logout").header("Authorization",auth)).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/account").header("Authorization",auth)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/auth/login").contentType("application/json")
            .content(credentials(name,"incorrect-password"))).andExpect(status().isUnauthorized());
        var login = mvc.perform(post("/api/v1/auth/login").contentType("application/json")
            .content(credentials(name,"correct-horse-battery"))).andExpect(status().isOk()).andReturn();
        String next = json.readTree(login.getResponse().getContentAsString()).get("token").asText();
        jdbc.update("update sessions set expires_at=now()-interval '1 second' where token_hash=?",SecurityConfig.hashToken(next));
        mvc.perform(get("/api/v1/account").header("Authorization","Bearer "+next)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/auth/register").contentType("application/json")
            .content(credentials(name,"correct-horse-battery"))).andExpect(status().isConflict());
    }
}
