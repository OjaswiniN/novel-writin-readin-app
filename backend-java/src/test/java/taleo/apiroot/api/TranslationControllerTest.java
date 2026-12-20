package taleo.apiroot.api;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import java.util.UUID;
import java.util.Map;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties={"taleo.translation.worker-enabled=true","taleo.translation.initial-delay-ms=3600000"})
@AutoConfigureMockMvc
@Import(TranslationControllerTest.FixtureProvider.class)
class TranslationControllerTest {
    @TestConfiguration
    static class FixtureProvider {
        // Deterministic test fixture only: does not implement actual language translation.
        @Bean TranslationProvider provider(){return (source,target,title,body)->new TranslationProvider.Result("Fixture title","Fixture translated body");}
    }
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired TranslationWorker worker;
    private String account()throws Exception{
        String name="user_"+UUID.randomUUID().toString().replace("-","").substring(0,20);
        String auth="Bearer "+field(mvc.perform(post("/api/v1/auth/register").contentType("application/json")
            .content(json.writeValueAsString(Map.of("loginName",name,"password","correct-horse-battery"))))
            .andExpect(status().isCreated()),"token");
        mvc.perform(put("/api/v1/profiles/writer").header("Authorization",auth).contentType("application/json")
            .content(json.writeValueAsString(Map.of("handle",name,"displayName",name,"bio","")))).andExpect(status().isOk());
        return auth;
    }
    private String field(ResultActions r,String key)throws Exception{
        return json.readTree(r.andReturn().getResponse().getContentAsString()).get(key).asText();
    }
    @Test void translationIsRevisionBoundAndAuthorControlled()throws Exception{
        String author=account(),reader=account();
        String id=field(mvc.perform(post("/api/v1/writer/books").header("Authorization",author).contentType("application/json")
            .content("{\"title\":\"Book\",\"description\":\"Story\",\"language\":\"en\"}")).andExpect(status().isCreated()),"id");
        String book="/api/v1/writer/books/"+id;
        String chapter=field(mvc.perform(post(book+"/chapters").header("Authorization",author).contentType("application/json")
            .content("{\"title\":\"Chapter\",\"body\":\"Original text\"}")).andExpect(status().isCreated()),"id");
        String w=book+"/chapters/"+chapter,r="/api/v1/reader/books/"+id+"/chapters/"+chapter;
        mvc.perform(put(w+"/translations/hi").header("Authorization",author).contentType("application/json")
            .content("{\"sourceRevision\":1,\"title\":\"अध्याय\",\"body\":\"मूल कहानी\"}")).andExpect(status().isOk());
        mvc.perform(get(r+"/translations/hi").header("Authorization",reader)).andExpect(status().isNotFound());
        mvc.perform(get(w+"/translations/hi").param("revision","1").header("Authorization",author)).andExpect(status().isOk()).andExpect(jsonPath("$.body").value("मूल कहानी"));
        mvc.perform(get(w+"/translations/hi").param("revision","1").header("Authorization",reader)).andExpect(status().isNotFound());
        mvc.perform(post(w+"/publish").header("Authorization",author).contentType("application/json")
            .content("{\"expectedRevision\":1}")).andExpect(status().isOk());
        mvc.perform(post(book+"/publish").header("Authorization",author)).andExpect(status().isOk());
        mvc.perform(get(r+"/translations/hi").header("Authorization",reader)).andExpect(status().isOk()).andExpect(jsonPath("$.origin").value("author"));
        mvc.perform(get(r+"/translation-options").header("Authorization",reader)).andExpect(status().isOk())
            .andExpect(jsonPath("$.sourceRevision").value(1)).andExpect(jsonPath("$.allowAi").value(false))
            .andExpect(jsonPath("$.translations[0].targetLanguage").value("hi"));
        mvc.perform(post(r+"/translations/ja").header("Authorization",reader)).andExpect(status().isForbidden());
        mvc.perform(put(book+"/translation-policy").header("Authorization",reader).contentType("application/json")
            .content("{\"allowAi\":true}")).andExpect(status().isNotFound());
        mvc.perform(put(book+"/translation-policy").header("Authorization",author).contentType("application/json")
            .content("{\"allowAi\":true}")).andExpect(status().isOk());
        String job=field(mvc.perform(post(r+"/translations/ja").header("Authorization",reader)).andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("pending")),"id");
        mvc.perform(post(r+"/translations/ja").header("Authorization",reader)).andExpect(jsonPath("$.id").value(job));
        worker.poll();
        mvc.perform(get(r+"/translations/ja").header("Authorization",reader)).andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("ready")).andExpect(jsonPath("$.origin").value("ai"))
            .andExpect(jsonPath("$.body").value("Fixture translated body"));
        mvc.perform(put(book+"/translation-policy").header("Authorization",author).contentType("application/json")
            .content("{\"allowAi\":false}")).andExpect(status().isOk());
        mvc.perform(get(r+"/translations/ja").header("Authorization",reader)).andExpect(status().isNotFound());
        mvc.perform(get(r+"/translations/hi").header("Authorization",reader)).andExpect(status().isOk());
        mvc.perform(put(w+"/draft").header("Authorization",author).contentType("application/json")
            .content("{\"expectedRevision\":1,\"title\":\"Edited\",\"body\":\"Changed text\"}")).andExpect(status().isOk());
        mvc.perform(get(r+"/translations/hi").header("Authorization",reader)).andExpect(status().isOk());
        mvc.perform(post(w+"/publish").header("Authorization",author).contentType("application/json")
            .content("{\"expectedRevision\":2}")).andExpect(status().isOk());
        mvc.perform(get(r+"/translations/hi").header("Authorization",reader)).andExpect(status().isNotFound());
    }
}
