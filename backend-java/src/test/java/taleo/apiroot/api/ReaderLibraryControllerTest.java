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
class ReaderLibraryControllerTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;

    private record User(UUID id,String auth) {}
    private User account() throws Exception {
        String name="user_"+UUID.randomUUID().toString().replace("-","").substring(0,20);
        var result=json.readTree(mvc.perform(post("/api/v1/auth/register").contentType("application/json")
            .content(json.writeValueAsString(Map.of("loginName",name,"password","correct-horse-battery"))))
            .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
        return new User(UUID.fromString(result.get("accountId").asText()),"Bearer "+result.get("token").asText());
    }
    private UUID publishedBook(UUID author) {
        UUID id=UUID.randomUUID();
        jdbc.update("insert into books(id,author_id,title,description,language,status,published_at) values (?,?,?,'','en','published',now())",
            id,author,"Test book");
        return id;
    }

    @Test void privateLibraryProgressAnnotationsAndOfflineQuota() throws Exception {
        User a=account(), b=account();
        String auth=a.auth(), other=b.auth(), base="/api/v1/reader";
        jdbc.update("insert into role_profiles(account_id,role,handle,display_name) values (?,'writer',?,'Author')",
            a.id(),"author_"+UUID.randomUUID().toString().replace("-","").substring(0,20));
        UUID book=publishedBook(a.id()), chapter=UUID.randomUUID();
        // Deferred FK requires chapter and initial revision in the same transaction.
        new org.springframework.transaction.support.TransactionTemplate(
            new org.springframework.jdbc.datasource.DataSourceTransactionManager(jdbc.getDataSource())).executeWithoutResult(s->{
            jdbc.update("insert into chapters(id,book_id,ordinal,draft_revision) values (?,?,1,1)",chapter,book);
            jdbc.update("insert into chapter_revisions(chapter_id,revision,title,body) values (?,1,'Chapter','Hello world')",chapter);
            jdbc.update("update chapters set published_revision=1 where id=?",chapter);
        });
        mvc.perform(put(base+"/library/"+book).header("Authorization",auth)).andExpect(status().isNoContent());
        mvc.perform(put(base+"/library/"+book).header("Authorization",auth)).andExpect(status().isNoContent());
        mvc.perform(get(base+"/library").header("Authorization",auth)).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get(base+"/library").header("Authorization",other)).andExpect(jsonPath("$.length()").value(0));
        String list=json.readTree(mvc.perform(post(base+"/lists").header("Authorization",auth)
            .contentType("application/json").content("{\"name\":\"Favorites\"}")).andExpect(status().isCreated())
            .andReturn().getResponse().getContentAsString()).get("id").asText();
        mvc.perform(put(base+"/lists/"+list+"/books/"+book).header("Authorization",auth)).andExpect(status().isNoContent());
        mvc.perform(get(base+"/lists/"+list+"/books").header("Authorization",other)).andExpect(status().isNotFound());
        mvc.perform(get(base+"/lists/"+list+"/books").header("Authorization",auth)).andExpect(jsonPath("$.length()").value(1));
        String progress=json.writeValueAsString(Map.of("chapterId",chapter,"chapterRevision",1,"position",5,"expectedVersion",0));
        mvc.perform(put(base+"/progress/"+book).header("Authorization",auth).contentType("application/json").content(progress))
            .andExpect(status().isOk()).andExpect(jsonPath("$.version").value(1));
        mvc.perform(put(base+"/progress/"+book).header("Authorization",auth).contentType("application/json").content(progress))
            .andExpect(status().isConflict());
        mvc.perform(get(base+"/progress/"+book).header("Authorization",other)).andExpect(status().isNotFound());
        mvc.perform(get(base+"/history").header("Authorization",other)).andExpect(jsonPath("$.length()").value(0));
        String annotation=json.writeValueAsString(Map.of("chapterId",chapter,"chapterRevision",1,"kind","highlight",
            "startOffset",0,"endOffset",5,"note","Private note"));
        String annotationId=json.readTree(mvc.perform(post(base+"/books/"+book+"/annotations").header("Authorization",auth)
            .contentType("application/json").content(annotation)).andExpect(status().isCreated())
            .andReturn().getResponse().getContentAsString()).get("id").asText();
        mvc.perform(get(base+"/books/"+book+"/annotations").header("Authorization",other)).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(delete(base+"/annotations/"+annotationId).header("Authorization",other)).andExpect(status().isNoContent());
        mvc.perform(get(base+"/books/"+book+"/annotations").header("Authorization",auth)).andExpect(jsonPath("$[0].note").value("Private note"));
        mvc.perform(post(base+"/books/"+book+"/annotations").header("Authorization",auth)
            .contentType("application/json").content(annotation)).andExpect(status().isCreated()).andExpect(jsonPath("$.id").value(annotationId));
        mvc.perform(get(base+"/annotations").param("kind","highlight").header("Authorization",auth))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].excerpt").value("Hello")).andExpect(jsonPath("$[0].bookTitle").value("Test book"));
        mvc.perform(get(base+"/annotations").header("Authorization",other)).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(put(base+"/annotations/"+annotationId).header("Authorization",other).contentType("application/json")
            .content("{\"note\":\"Not mine\",\"expectedVersion\":1}")).andExpect(status().isNotFound());
        mvc.perform(put(base+"/annotations/"+annotationId).header("Authorization",auth).contentType("application/json")
            .content("{\"note\":\"Edited private note\",\"expectedVersion\":1}")).andExpect(status().isOk()).andExpect(jsonPath("$.version").value(2));
        mvc.perform(put(base+"/annotations/"+annotationId).header("Authorization",auth).contentType("application/json")
            .content("{\"note\":\"Stale edit\",\"expectedVersion\":1}")).andExpect(status().isConflict());
        mvc.perform(delete(base+"/annotations/"+annotationId).param("expectedVersion","1").header("Authorization",auth))
            .andExpect(status().isConflict());
        mvc.perform(post(base+"/books/"+book+"/annotations").param("preserveExisting","true").header("Authorization",auth)
            .contentType("application/json").content(json.writeValueAsString(Map.of("chapterId",chapter,"chapterRevision",1,"kind","highlight",
              "startOffset",0,"endOffset",5,"note","Edited private note","color","#F6E3A0"))))
            .andExpect(status().isConflict());
        mvc.perform(get(base+"/annotations").param("kind","highlight").header("Authorization",auth))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].version").value(2));
        for(String kind:java.util.List.of("note","quote","vocabulary","bookmark")){
            mvc.perform(post(base+"/books/"+book+"/annotations").header("Authorization",auth).contentType("application/json")
                .content(json.writeValueAsString(Map.of("chapterId",chapter,"chapterRevision",1,"kind",kind,"startOffset",0,
                    "endOffset",kind.equals("bookmark")?0:5,"note",kind.equals("bookmark")?"":"Private "+kind))))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.kind").value(kind));
        }
        mvc.perform(get(base+"/books/"+book+"/annotations").param("chapterId",chapter.toString()).param("revision","1").header("Authorization",auth))
            .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(5));
        UUID second=publishedBook(a.id()),third=publishedBook(a.id()),fourth=publishedBook(a.id());
        for(UUID id:java.util.List.of(book,second,third)) mvc.perform(put(base+"/offline/"+id).header("Authorization",auth)).andExpect(status().isNoContent());
        mvc.perform(put(base+"/offline/"+fourth).header("Authorization",auth)).andExpect(status().isConflict());
        mvc.perform(get(base+"/offline").header("Authorization",other)).andExpect(jsonPath("$.books.length()").value(0));
        mvc.perform(delete(base+"/offline/"+book).header("Authorization",auth)).andExpect(status().isNoContent());
        mvc.perform(put(base+"/offline/"+fourth).header("Authorization",auth)).andExpect(status().isNoContent());
        mvc.perform(delete(base+"/library/"+book).header("Authorization",auth)).andExpect(status().isNoContent());
        mvc.perform(get(base+"/library").header("Authorization",auth)).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(get(base+"/history").header("Authorization",auth)).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get(base+"/history/details").header("Authorization",auth)).andExpect(status().isOk()).andExpect(jsonPath("$[0].bookTitle").value("Test book"));
        mvc.perform(get(base+"/history/details").header("Authorization",other)).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(delete(base+"/history").header("Authorization",auth)).andExpect(status().isNoContent());
        mvc.perform(get(base+"/annotations").header("Authorization",auth)).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(5));
        mvc.perform(get(base+"/history").header("Authorization",auth)).andExpect(jsonPath("$.length()").value(0));
    }
}
