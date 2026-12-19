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

@SpringBootTest
@AutoConfigureMockMvc
class PublishingControllerTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;

    private String auth(boolean writer) throws Exception {
        String name="user_"+UUID.randomUUID().toString().replace("-","").substring(0,20);
        String token=field(mvc.perform(post("/api/v1/auth/register").contentType("application/json")
            .content(json.writeValueAsString(Map.of("loginName",name,"password","correct-horse-battery"))))
            .andExpect(status().isCreated()),"token");
        String auth="Bearer "+token;
        if(writer) mvc.perform(put("/api/v1/profiles/writer").header("Authorization",auth)
            .contentType("application/json").content(json.writeValueAsString(Map.of("handle",name,"displayName","Author","bio",""))))
            .andExpect(status().isOk());
        return auth;
    }
    private String field(ResultActions action,String name) throws Exception {
        return json.readTree(action.andReturn().getResponse().getContentAsString()).get(name).asText();
    }

    @Test void draftIsolationPublicationAndRevisionConflicts() throws Exception {
        String author=auth(true), outsider=auth(false);
        String bookBody="{\"title\":\"Test story\",\"description\":\"A story\",\"language\":\"en\"}";
        mvc.perform(post("/api/v1/writer/books").header("Authorization",outsider)
            .contentType("application/json").content(bookBody)).andExpect(status().isForbidden());
        String book=field(mvc.perform(post("/api/v1/writer/books").header("Authorization",author)
            .contentType("application/json").content(bookBody)).andExpect(status().isCreated()),"id");
        String writer="/api/v1/writer/books/"+book, reader="/api/v1/reader/books/"+book;
        mvc.perform(get(writer).header("Authorization",outsider)).andExpect(status().isNotFound());
        mvc.perform(get(reader).header("Authorization",outsider)).andExpect(status().isNotFound());
        mvc.perform(post(writer+"/publish").header("Authorization",author)).andExpect(status().isConflict());
        String chapter=field(mvc.perform(post(writer+"/chapters").header("Authorization",author)
            .contentType("application/json").content("{\"title\":\"Chapter One\",\"body\":\"Original text\"}"))
            .andExpect(status().isCreated()),"id");
        String w=writer+"/chapters/"+chapter, r=reader+"/chapters/"+chapter;
        mvc.perform(get(w+"/draft").header("Authorization",outsider)).andExpect(status().isNotFound());
        mvc.perform(post(w+"/publish").header("Authorization",author).contentType("application/json")
            .content("{\"expectedRevision\":1}")).andExpect(status().isOk());
        mvc.perform(get(r).header("Authorization",outsider)).andExpect(status().isNotFound());
        mvc.perform(post(writer+"/publish").header("Authorization",author)).andExpect(status().isOk());
        mvc.perform(get(r).header("Authorization",outsider)).andExpect(status().isOk())
            .andExpect(jsonPath("$.body").value("Original text"));
        String save="{\"expectedRevision\":1,\"title\":\"Edited Chapter\",\"body\":\"New private draft\"}";
        mvc.perform(put(w+"/draft").header("Authorization",author).contentType("application/json").content(save))
            .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(2));
        mvc.perform(put(w+"/draft").header("Authorization",author).contentType("application/json").content(save))
            .andExpect(status().isConflict());
        mvc.perform(get(w+"/revisions").header("Authorization",author)).andExpect(status().isOk())
            .andExpect(jsonPath("$[0].revision").value(2)).andExpect(jsonPath("$[1].revision").value(1));
        mvc.perform(get(r).header("Authorization",outsider)).andExpect(status().isOk())
            .andExpect(jsonPath("$.body").value("Original text"));
        mvc.perform(post(w+"/publish").header("Authorization",author).contentType("application/json")
            .content("{\"expectedRevision\":1}")).andExpect(status().isConflict());
        mvc.perform(post(w+"/publish").header("Authorization",author).contentType("application/json")
            .content("{\"expectedRevision\":2}")).andExpect(status().isOk());
        mvc.perform(get(r).header("Authorization",outsider)).andExpect(status().isOk())
            .andExpect(jsonPath("$.body").value("New private draft"));
        mvc.perform(post(writer+"/unpublish").header("Authorization",outsider)).andExpect(status().isNotFound());
        mvc.perform(post(writer+"/unpublish").header("Authorization",author)).andExpect(status().isOk());
        mvc.perform(get(r).header("Authorization",outsider)).andExpect(status().isNotFound());
        mvc.perform(get(w+"/draft").header("Authorization",author)).andExpect(status().isOk());
    }
}
