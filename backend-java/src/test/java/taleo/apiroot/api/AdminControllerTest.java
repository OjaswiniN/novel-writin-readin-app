package taleo.apiroot.api;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import java.util.UUID;
import java.util.Map;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class AdminControllerTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;
    record User(UUID id,String auth,String handle){}
    private User user()throws Exception{
        String name="user_"+UUID.randomUUID().toString().replace("-","").substring(0,20);
        var r=json.readTree(mvc.perform(post("/api/v1/auth/register").contentType("application/json")
            .content(json.writeValueAsString(Map.of("loginName",name,"password","correct-horse-battery"))))
            .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
        User u=new User(UUID.fromString(r.get("accountId").asText()),"Bearer "+r.get("token").asText(),name);
        for(String role:java.util.List.of("reader","writer")) mvc.perform(put("/api/v1/profiles/"+role).header("Authorization",u.auth())
            .contentType("application/json").content(json.writeValueAsString(Map.of("handle",name,"displayName",name,"bio",""))))
            .andExpect(status().isOk());
        return u;
    }
    private String field(ResultActions r,String name)throws Exception{
        return json.readTree(r.andReturn().getResponse().getContentAsString()).get(name).asText();
    }
    @Test void staffAuthorizationBookModerationAndSuspension()throws Exception{
        User admin=user(),moderator=user(),author=user(),reader=user();
        // Only operators provision staff; a normal user can never set a role through the API.
        jdbc.update("insert into admin_staff(account_id,staff_role) values (?,'admin'),(?,'moderator')",admin.id(),moderator.id());
        String base="/api/v1/admin";
        mvc.perform(get(base+"/metrics").header("Authorization",reader.auth())).andExpect(status().isForbidden());
        mvc.perform(get(base+"/metrics").header("Authorization",moderator.auth())).andExpect(status().isOk());
        mvc.perform(get(base+"/users").header("Authorization",moderator.auth())).andExpect(status().isForbidden());
        mvc.perform(get(base+"/users").header("Authorization",admin.auth())).andExpect(status().isOk());
        String book=field(mvc.perform(post("/api/v1/writer/books").header("Authorization",author.auth()).contentType("application/json")
            .content("{\"title\":\"Review book\",\"description\":\"Story\",\"language\":\"en\"}")).andExpect(status().isCreated()),"id");
        String w="/api/v1/writer/books/"+book,r="/api/v1/reader/books/"+book;
        String chapter=field(mvc.perform(post(w+"/chapters").header("Authorization",author.auth()).contentType("application/json")
            .content("{\"title\":\"Chapter\",\"body\":\"Text\"}")).andExpect(status().isCreated()),"id");
        mvc.perform(post(w+"/chapters/"+chapter+"/publish").header("Authorization",author.auth()).contentType("application/json")
            .content("{\"expectedRevision\":1}")).andExpect(status().isOk());
        mvc.perform(post(w+"/publish").header("Authorization",author.auth())).andExpect(status().isOk());
        String report=field(mvc.perform(post("/api/v1/safety/reader/reports/book/"+book).header("Authorization",reader.auth())
            .contentType("application/json").content("{\"reason\":\"spam\",\"details\":\"Report\"}")).andExpect(status().isCreated()),"id");
        mvc.perform(get(base+"/reports/"+report+"/evidence").header("Authorization",moderator.auth())).andExpect(status().isOk())
            .andExpect(jsonPath("$.available").value(true));
        String reason="{\"reason\":\"Moderation test\"}";
        mvc.perform(post(base+"/books/"+book+"/block").header("Authorization",moderator.auth()).contentType("application/json").content(reason))
            .andExpect(status().isNoContent());
        mvc.perform(get(r).header("Authorization",reader.auth())).andExpect(status().isNotFound());
        mvc.perform(post(w+"/publish").header("Authorization",author.auth())).andExpect(status().isForbidden());
        mvc.perform(put(base+"/reports/"+report+"/status").header("Authorization",moderator.auth()).contentType("application/json")
            .content("{\"status\":\"resolved\",\"reason\":\"Reviewed\"}")).andExpect(status().isOk());
        mvc.perform(post(base+"/books/"+book+"/restore").header("Authorization",moderator.auth()).contentType("application/json").content(reason))
            .andExpect(status().isNoContent());
        mvc.perform(get(r).header("Authorization",reader.auth())).andExpect(status().isNotFound());
        mvc.perform(post(w+"/publish").header("Authorization",author.auth())).andExpect(status().isOk());
        mvc.perform(post(base+"/users/"+author.id()+"/suspend").header("Authorization",moderator.auth()).contentType("application/json").content(reason))
            .andExpect(status().isForbidden());
        mvc.perform(post(base+"/users/"+author.id()+"/suspend").header("Authorization",admin.auth()).contentType("application/json").content(reason))
            .andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/account").header("Authorization",author.auth())).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/auth/reactivate").contentType("application/json")
            .content(json.writeValueAsString(Map.of("loginName",author.handle(),"password","correct-horse-battery")))).andExpect(status().isConflict());
        mvc.perform(post(base+"/users/"+author.id()+"/restore").header("Authorization",admin.auth()).contentType("application/json").content(reason))
            .andExpect(status().isNoContent());
        mvc.perform(post(base+"/users/"+moderator.id()+"/suspend").header("Authorization",admin.auth()).contentType("application/json").content(reason))
            .andExpect(status().isForbidden());
        mvc.perform(get(base+"/audit").header("Authorization",admin.auth())).andExpect(status().isOk());
        org.junit.jupiter.api.Assertions.assertTrue(jdbc.queryForObject("select count(*) from admin_audit where actor_id in (?,?)",Long.class,admin.id(),moderator.id())>=6);
    }
}
