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
class SocialControllerTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    record User(String auth,String handle) {}
    private User user() throws Exception {
        String name="user_"+UUID.randomUUID().toString().replace("-","").substring(0,20);
        String token=field(mvc.perform(post("/api/v1/auth/register").contentType("application/json")
            .content(json.writeValueAsString(Map.of("loginName",name,"password","correct-horse-battery"))))
            .andExpect(status().isCreated()),"token");
        User u=new User("Bearer "+token,name);
        for(String role:java.util.List.of("reader","writer")) mvc.perform(put("/api/v1/profiles/"+role)
            .header("Authorization",u.auth()).contentType("application/json")
            .content(json.writeValueAsString(Map.of("handle",name,"displayName",name,"bio","")))).andExpect(status().isOk());
        return u;
    }
    private String field(ResultActions action,String name) throws Exception {
        return json.readTree(action.andReturn().getResponse().getContentAsString()).get(name).asText();
    }
    @Test void followsAnonymousCommentsVotesAndAwards() throws Exception {
        User a=user(),b=user();
        String social="/api/v1/social/reader";
        String writer="/api/v1/social/writer";
        for(String role:java.util.List.of("reader","writer")) {
            mvc.perform(put(social+"/follows/"+role+"/"+a.handle()).header("Authorization",b.auth())).andExpect(status().isNoContent());
            mvc.perform(put(social+"/follows/"+role+"/"+a.handle()).header("Authorization",b.auth())).andExpect(status().isNoContent());
            mvc.perform(get(social+"/profiles/"+role+"/"+a.handle()+"/follow-stats").header("Authorization",b.auth()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.followers").value(1)).andExpect(jsonPath("$.followedByMe").value(true));
        }
        mvc.perform(get(writer+"/following").header("Authorization",b.auth())).andExpect(jsonPath("$.length()").value(0));
        String book=field(mvc.perform(post("/api/v1/writer/books").header("Authorization",a.auth()).contentType("application/json")
            .content("{\"title\":\"Book\",\"description\":\"Story\",\"language\":\"en\"}")).andExpect(status().isCreated()),"id");
        String studio="/api/v1/writer/books/"+book;
        String chapter=field(mvc.perform(post(studio+"/chapters").header("Authorization",a.auth()).contentType("application/json")
            .content("{\"title\":\"Chapter\",\"body\":\"Hello world\"}")).andExpect(status().isCreated()),"id");
        mvc.perform(post(studio+"/chapters/"+chapter+"/publish").header("Authorization",a.auth()).contentType("application/json")
            .content("{\"expectedRevision\":1}")).andExpect(status().isOk());
        mvc.perform(post(studio+"/publish").header("Authorization",a.auth())).andExpect(status().isOk());
        String path=social+"/books/"+book+"/chapters/"+chapter;
        String comment=field(mvc.perform(post(path+"/comments").header("Authorization",b.auth()).contentType("application/json")
            .content("{\"chapterRevision\":1,\"body\":\"Amazing!\",\"anonymous\":true,\"startOffset\":0,\"endOffset\":5}"))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.authorHandle").doesNotExist()),"id");
        mvc.perform(get(path+"/comments").header("Authorization",a.auth())).andExpect(status().isOk())
            .andExpect(jsonPath("$[0].authorHandle").doesNotExist()).andExpect(jsonPath("$[0].authorRole").doesNotExist())
            .andExpect(jsonPath("$[0].mine").value(false)).andExpect(jsonPath("$[0].startOffset").value(0));
        mvc.perform(post(path+"/comments").header("Authorization",a.auth()).contentType("application/json")
            .content(json.writeValueAsString(Map.of("chapterRevision",1,"body","Thanks","anonymous",false,"parentId",comment))))
            .andExpect(status().isCreated());
        mvc.perform(get(path+"/comments?parentId="+comment).header("Authorization",b.auth()))
            .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
        for(int i=0;i<2;i++) {
            mvc.perform(put(social+"/comments/"+comment+"/like").header("Authorization",a.auth())).andExpect(status().isNoContent());
            mvc.perform(put(social+"/comments/"+comment+"/awards/ink").header("Authorization",a.auth())).andExpect(status().isNoContent());
        }
        mvc.perform(put(social+"/comments/"+comment+"/awards/premium").header("Authorization",a.auth())).andExpect(status().isBadRequest());
        mvc.perform(put(social+"/comments/"+comment+"/awards/heart").header("Authorization",b.auth())).andExpect(status().isBadRequest());
        mvc.perform(get(path+"/comments").header("Authorization",a.auth())).andExpect(jsonPath("$[0].likes").value(1))
            .andExpect(jsonPath("$[0].awards").value(1));
        mvc.perform(get(social+"/awards").header("Authorization",a.auth())).andExpect(jsonPath("$.length()").value(5));
        for(int i=0;i<2;i++) mvc.perform(put(path+"/vote").header("Authorization",b.auth()).contentType("application/json")
            .content("{\"anonymous\":true}")).andExpect(status().isOk()).andExpect(jsonPath("$.votes").value(1));
        mvc.perform(get(path+"/vote").header("Authorization",a.auth())).andExpect(jsonPath("$.votes").value(1))
            .andExpect(jsonPath("$.votedByMe").value(false)).andExpect(jsonPath("$.anonymous").doesNotExist());
        mvc.perform(put(writer+"/books/"+book+"/chapters/"+chapter+"/vote").header("Authorization",b.auth())
            .contentType("application/json").content("{\"anonymous\":false}")).andExpect(status().isConflict());
        mvc.perform(delete(social+"/comments/"+comment).header("Authorization",a.auth())).andExpect(status().isNotFound());
        mvc.perform(delete(writer+"/comments/"+comment).header("Authorization",a.auth())).andExpect(status().isNoContent());
        mvc.perform(get(path+"/comments").header("Authorization",b.auth())).andExpect(jsonPath("$[0].deleted").value(true))
            .andExpect(jsonPath("$[0].body").doesNotExist());
    }
}
