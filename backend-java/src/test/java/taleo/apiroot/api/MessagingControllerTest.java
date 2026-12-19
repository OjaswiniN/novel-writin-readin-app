package taleo.apiroot.api;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import java.util.UUID;
import java.util.Map;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties="taleo.community.creation-enabled=true")
@AutoConfigureMockMvc
class MessagingControllerTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    record User(String auth,String handle) {}
    private User user() throws Exception {
        String name="user_"+UUID.randomUUID().toString().replace("-","").substring(0,20);
        String token=field(mvc.perform(post("/api/v1/auth/register").contentType("application/json")
            .content(json.writeValueAsString(Map.of("loginName",name,"password","correct-horse-battery"))))
            .andExpect(status().isCreated()),"token");
        User u=new User("Bearer "+token,name);
        for(String role:java.util.List.of("reader","writer")) mvc.perform(put("/api/v1/profiles/"+role).header("Authorization",u.auth())
            .contentType("application/json").content(json.writeValueAsString(Map.of("handle",name,"displayName",name,"bio","")))).andExpect(status().isOk());
        return u;
    }
    private String field(ResultActions r,String name) throws Exception {
        return json.readTree(r.andReturn().getResponse().getContentAsString()).get(name).asText();
    }
    @Test void consentPrivateMessagesGroupMembershipAndPreferences() throws Exception {
        User a=user(),b=user(),c=user();
        String base="/api/v1/chat/reader", writer="/api/v1/chat/writer";
        String thread=field(mvc.perform(post(base+"/direct").header("Authorization",a.auth()).contentType("application/json")
            .content(json.writeValueAsString(Map.of("role","writer","handle",b.handle())))).andExpect(status().isOk()),"id");
        String path=base+"/direct/"+thread,peer=writer+"/direct/"+thread;
        mvc.perform(post(path+"/messages").header("Authorization",a.auth()).contentType("application/json").content("{\"body\":\"Hello\"}"))
            .andExpect(status().isForbidden());
        mvc.perform(get(peer+"/messages").header("Authorization",c.auth())).andExpect(status().isNotFound());
        mvc.perform(post(path+"/decision").header("Authorization",a.auth()).contentType("application/json").content("{\"accept\":true}"))
            .andExpect(status().isForbidden());
        mvc.perform(post(peer+"/decision").header("Authorization",b.auth()).contentType("application/json").content("{\"accept\":true}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.state").value("accepted"));
        String message=field(mvc.perform(post(path+"/messages").header("Authorization",a.auth()).contentType("application/json")
            .content("{\"body\":\"Private hello\"}")).andExpect(status().isCreated()),"id");
        mvc.perform(get(peer+"/messages").header("Authorization",b.auth())).andExpect(jsonPath("$[0].body").value("Private hello"));
        mvc.perform(get(base+"/direct/"+thread+"/messages").header("Authorization",b.auth())).andExpect(status().isNotFound());
        mvc.perform(get(writer+"/notifications?category=direct_message").header("Authorization",b.auth()))
            .andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].resourceId").value(message));
        mvc.perform(get(base+"/notifications").header("Authorization",b.auth())).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(put(writer+"/notification-preferences/direct_message").header("Authorization",b.auth())
            .contentType("application/json").content("{\"inApp\":false,\"email\":true}")).andExpect(status().isNoContent());
        mvc.perform(post(path+"/messages").header("Authorization",a.auth()).contentType("application/json").content("{\"body\":\"Second\"}"))
            .andExpect(status().isCreated());
        mvc.perform(get(writer+"/notifications?category=direct_message").header("Authorization",b.auth())).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(put(writer+"/notifications/read-all").header("Authorization",b.auth())).andExpect(status().isNoContent());
        mvc.perform(get(writer+"/notifications/unread-count").header("Authorization",b.auth())).andExpect(jsonPath("$.count").value(0));
        mvc.perform(delete(peer+"/messages/"+message).header("Authorization",b.auth())).andExpect(status().isNotFound());

        String groups="/api/v1/community/reader/groups";
        String group=field(mvc.perform(post(groups).header("Authorization",a.auth()).contentType("application/json")
            .content("{\"name\":\"Group\",\"description\":\"\",\"visibility\":\"public\",\"approvalRequired\":false,\"memberInvites\":false}"))
            .andExpect(status().isCreated()),"id");
        mvc.perform(post(groups+"/"+group+"/join").header("Authorization",b.auth())).andExpect(status().isOk());
        String chat=base+"/groups/"+group;
        String msg=field(mvc.perform(post(chat+"/messages").header("Authorization",a.auth()).contentType("application/json")
            .content(json.writeValueAsString(Map.of("body","Group hello @reader:"+b.handle())))).andExpect(status().isCreated()),"id");
        mvc.perform(get(chat+"/messages").header("Authorization",c.auth())).andExpect(status().isNotFound());
        mvc.perform(get(chat+"/messages").header("Authorization",b.auth())).andExpect(jsonPath("$[0].body").value("Group hello @reader:"+b.handle()));
        mvc.perform(put(chat+"/pins/"+msg).header("Authorization",b.auth())).andExpect(status().isForbidden());
        mvc.perform(put(chat+"/pins/"+msg).header("Authorization",a.auth())).andExpect(status().isNoContent());
        mvc.perform(get(chat+"/pin").header("Authorization",b.auth())).andExpect(jsonPath("$.id").value(msg));
        mvc.perform(get(base+"/notifications?category=group_message").header("Authorization",b.auth())).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get(base+"/notifications?category=mention").header("Authorization",b.auth())).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(put(groups+"/"+group+"/mute").header("Authorization",b.auth()).contentType("application/json")
            .content("{\"muted\":true}")).andExpect(status().isNoContent());
        mvc.perform(post(chat+"/messages").header("Authorization",a.auth()).contentType("application/json").content("{\"body\":\"Muted\"}"))
            .andExpect(status().isCreated());
        mvc.perform(get(base+"/notifications?category=group_message").header("Authorization",b.auth())).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(post(groups+"/"+group+"/leave").header("Authorization",b.auth())).andExpect(status().isNoContent());
        mvc.perform(get(chat+"/messages").header("Authorization",b.auth())).andExpect(status().isNotFound());
        mvc.perform(delete(chat+"/messages/"+msg).header("Authorization",a.auth())).andExpect(status().isNoContent());
        mvc.perform(get(chat+"/pin").header("Authorization",a.auth())).andExpect(status().isNotFound());
    }
}
