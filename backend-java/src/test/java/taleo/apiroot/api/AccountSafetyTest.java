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

@SpringBootTest
@AutoConfigureMockMvc
class AccountSafetyTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    record User(String auth,String handle) {}
    private static final String PASSWORD="correct-horse-battery";
    private String credentials(String name,String password)throws Exception{
        return json.writeValueAsString(Map.of("loginName",name,"password",password));
    }
    private String token(ResultActions r)throws Exception{
        return "Bearer "+json.readTree(r.andReturn().getResponse().getContentAsString()).get("token").asText();
    }
    private User user()throws Exception{
        String name="user_"+UUID.randomUUID().toString().replace("-","").substring(0,20);
        String auth=token(mvc.perform(post("/api/v1/auth/register").contentType("application/json").content(credentials(name,PASSWORD)))
            .andExpect(status().isCreated()));
        for(String role:java.util.List.of("reader","writer"))mvc.perform(put("/api/v1/profiles/"+role).header("Authorization",auth)
            .contentType("application/json").content(json.writeValueAsString(Map.of("handle",name,"displayName",name,"bio",""))))
            .andExpect(status().isOk());
        return new User(auth,name);
    }

    @Test void accountLifecycleRevokesSessions()throws Exception{
        User a=user();
        String another=token(mvc.perform(post("/api/v1/auth/login").contentType("application/json").content(credentials(a.handle(),PASSWORD)))
            .andExpect(status().isOk()));
        String changed="another-strong-pass";
        mvc.perform(post("/api/v1/account/password").header("Authorization",a.auth()).contentType("application/json")
            .content(json.writeValueAsString(Map.of("currentPassword",PASSWORD,"newPassword",changed)))).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/account").header("Authorization",another)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/auth/login").contentType("application/json").content(credentials(a.handle(),PASSWORD)))
            .andExpect(status().isUnauthorized());
        String auth=token(mvc.perform(post("/api/v1/auth/login").contentType("application/json").content(credentials(a.handle(),changed)))
            .andExpect(status().isOk()));
        mvc.perform(post("/api/v1/account/deactivate").header("Authorization",auth).contentType("application/json")
            .content(json.writeValueAsString(Map.of("password",changed)))).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/account").header("Authorization",auth)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/auth/login").contentType("application/json").content(credentials(a.handle(),changed)))
            .andExpect(status().isUnauthorized());
        String reactive=token(mvc.perform(post("/api/v1/auth/reactivate").contentType("application/json").content(credentials(a.handle(),changed)))
            .andExpect(status().isOk()));
        mvc.perform(get("/api/v1/profiles/writer").header("Authorization",reactive)).andExpect(status().isOk());
        mvc.perform(post("/api/v1/account/delete").header("Authorization",reactive).contentType("application/json")
            .content(json.writeValueAsString(Map.of("password",changed,"confirmation","DELETE")))).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/account").header("Authorization",reactive)).andExpect(status().isUnauthorized());
    }
    @Test void sharedBlocksAndModeSpecificContactSettings()throws Exception{
        User a=user(),b=user();
        String safety="/api/v1/safety/reader",social="/api/v1/social/reader",chat="/api/v1/chat/reader/direct";
        mvc.perform(put(safety+"/permissions").header("Authorization",a.auth()).contentType("application/json")
            .content("{\"dmPolicy\":\"nobody\",\"invitePolicy\":\"following\"}")).andExpect(status().isOk());
        mvc.perform(get("/api/v1/safety/writer/permissions").header("Authorization",a.auth())).andExpect(jsonPath("$.dmPolicy").value("everyone"));
        String target=json.writeValueAsString(Map.of("role","reader","handle",a.handle()));
        mvc.perform(post(chat).header("Authorization",b.auth()).contentType("application/json").content(target)).andExpect(status().isForbidden());
        mvc.perform(put(social+"/follows/reader/"+a.handle()).header("Authorization",b.auth())).andExpect(status().isNoContent());
        mvc.perform(put(safety+"/blocks/reader/"+b.handle()).header("Authorization",a.auth())).andExpect(status().isNoContent());
        mvc.perform(put("/api/v1/social/writer/follows/writer/"+a.handle()).header("Authorization",b.auth())).andExpect(status().isForbidden());
        mvc.perform(get(social+"/profiles/reader/"+a.handle()+"/follow-stats").header("Authorization",b.auth()))
            .andExpect(jsonPath("$.followers").value(0));
        mvc.perform(post(safety+"/reports/profile/reader/"+b.handle()).header("Authorization",a.auth()).contentType("application/json")
            .content("{\"reason\":\"spam\",\"details\":\"Spam report\"}")).andExpect(status().isCreated()).andExpect(jsonPath("$.status").value("submitted"));
        mvc.perform(get(safety+"/reports").header("Authorization",b.auth())).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(get(safety+"/reports").header("Authorization",a.auth())).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(delete(safety+"/blocks/reader/"+b.handle()).header("Authorization",a.auth())).andExpect(status().isNoContent());
        mvc.perform(put(social+"/follows/reader/"+a.handle()).header("Authorization",b.auth())).andExpect(status().isNoContent());
    }
}
