package taleo.apiroot.api;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import java.util.Map;
import java.util.UUID;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties="taleo.community.creation-enabled=true")
@AutoConfigureMockMvc
class CommunityGroupControllerTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    private record User(String auth,String handle) {}
    private User user() throws Exception {
        String name="user_"+UUID.randomUUID().toString().replace("-","").substring(0,20);
        String token=field(mvc.perform(post("/api/v1/auth/register").contentType("application/json")
            .content(json.writeValueAsString(Map.of("loginName",name,"password","correct-horse-battery"))))
            .andExpect(status().isCreated()),"token");
        User u=new User("Bearer "+token,name);
        for(String role:java.util.List.of("reader","writer")) {
            mvc.perform(put("/api/v1/profiles/"+role).header("Authorization",u.auth())
                .contentType("application/json").content(json.writeValueAsString(Map.of("handle",name,"displayName",name,"bio",""))))
                .andExpect(status().isOk());
        }
        return u;
    }
    private String field(ResultActions r,String field) throws Exception {
        return json.readTree(r.andReturn().getResponse().getContentAsString()).get(field).asText();
    }
    private String firstId(ResultActions r) throws Exception {
        return json.readTree(r.andReturn().getResponse().getContentAsString()).get(0).get("id").asText();
    }

    @Test void privateInvitationsRolesLinksAndApproval() throws Exception {
        User a=user(),b=user(),c=user();
        String base="/api/v1/community/reader/groups";
        String details="{\"name\":\"Book club\",\"description\":\"\",\"visibility\":\"private\",\"approvalRequired\":true,\"memberInvites\":false}";
        String id=field(mvc.perform(post(base).header("Authorization",a.auth()).contentType("application/json")
            .content(details)).andExpect(status().isCreated()),"id");
        String g=base+"/"+id;
        mvc.perform(get(g).header("Authorization",b.auth())).andExpect(status().isNotFound());
        mvc.perform(post(g+"/join").header("Authorization",b.auth())).andExpect(status().isNotFound());
        mvc.perform(post(g+"/invitations").header("Authorization",a.auth()).contentType("application/json")
            .content(json.writeValueAsString(Map.of("profileRole","reader","handle",b.handle())))).andExpect(status().isNoContent());
        mvc.perform(get(base+"/invitations").header("Authorization",b.auth())).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/v1/community/writer/groups/invitations").header("Authorization",b.auth()))
            .andExpect(jsonPath("$.length()").value(0));
        mvc.perform(post(g+"/invitations/accept").header("Authorization",b.auth())).andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("pending"));
        String req=firstId(mvc.perform(get(g+"/requests").header("Authorization",a.auth())).andExpect(status().isOk()));
        mvc.perform(post(g+"/requests/"+req+"/approve").header("Authorization",c.auth())).andExpect(status().isNotFound());
        mvc.perform(post(g+"/requests/"+req+"/approve").header("Authorization",a.auth())).andExpect(status().isNoContent());
        mvc.perform(get(g+"/members").header("Authorization",b.auth())).andExpect(jsonPath("$.length()").value(2));
        mvc.perform(get("/api/v1/community/writer/groups/"+id+"/members").header("Authorization",b.auth()))
            .andExpect(status().isNotFound());
        mvc.perform(post(g+"/invite-link").header("Authorization",b.auth())).andExpect(status().isForbidden());
        var members=json.readTree(mvc.perform(get(g+"/members").header("Authorization",a.auth())).andReturn().getResponse().getContentAsString());
        String bid=null,aid=null;
        for(var m:members) {
            if(m.get("handle").asText().equals(b.handle())) bid=m.get("id").asText();
            if(m.get("handle").asText().equals(a.handle())) aid=m.get("id").asText();
        }
        mvc.perform(put(g+"/members/"+bid+"/role").header("Authorization",a.auth()).contentType("application/json")
            .content("{\"memberRole\":\"admin\"}")).andExpect(status().isNoContent());
        mvc.perform(delete(g+"/members/"+aid).header("Authorization",b.auth())).andExpect(status().isForbidden());
        String old=field(mvc.perform(post(g+"/invite-link").header("Authorization",b.auth())).andExpect(status().isOk()),"token");
        String link=field(mvc.perform(post(g+"/invite-link").header("Authorization",a.auth())).andExpect(status().isOk()),"token");
        mvc.perform(post(base+"/join-link").header("Authorization",c.auth()).contentType("application/json")
            .content(json.writeValueAsString(Map.of("token",old)))).andExpect(status().isNotFound());
        mvc.perform(post(base+"/join-link").header("Authorization",c.auth()).contentType("application/json")
            .content(json.writeValueAsString(Map.of("token",link)))).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("pending"));
        mvc.perform(delete(g+"/invite-link").header("Authorization",a.auth())).andExpect(status().isNoContent());
        mvc.perform(post(base+"/join-link").header("Authorization",c.auth()).contentType("application/json")
            .content(json.writeValueAsString(Map.of("token",link)))).andExpect(status().isNotFound());
        mvc.perform(delete(g+"/members/"+bid).header("Authorization",a.auth())).andExpect(status().isNoContent());
        mvc.perform(get(g+"/members").header("Authorization",b.auth())).andExpect(status().isNotFound());
        mvc.perform(post(g+"/leave").header("Authorization",a.auth())).andExpect(status().isConflict());
    }
}
