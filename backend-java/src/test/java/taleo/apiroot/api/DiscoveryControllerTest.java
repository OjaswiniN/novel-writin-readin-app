package taleo.apiroot.api;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.UUID;
import java.util.Map;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class DiscoveryControllerTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    record User(String auth,String handle) {}
    private User user()throws Exception{
        String name="user_"+UUID.randomUUID().toString().replace("-","").substring(0,20);
        String auth="Bearer "+field(mvc.perform(post("/api/v1/auth/register").contentType("application/json")
            .content(json.writeValueAsString(Map.of("loginName",name,"password","correct-horse-battery"))))
            .andExpect(status().isCreated()),"token");
        for(String role:java.util.List.of("reader","writer")) mvc.perform(put("/api/v1/profiles/"+role)
            .header("Authorization",auth).contentType("application/json").content(json.writeValueAsString(Map.of("handle",name,"displayName",name,"bio",""))))
            .andExpect(status().isOk());
        return new User(auth,name);
    }
    private String field(ResultActions r,String field)throws Exception{
        return json.readTree(r.andReturn().getResponse().getContentAsString()).get(field).asText();
    }
    @Test void discoveryPreferencesAndPrivacyPreservingReadingAnalytics()throws Exception{
        User author=user(),reader=user();
        String title="Mystery"+UUID.randomUUID().toString().replace("-","");
        String book=field(mvc.perform(post("/api/v1/writer/books").header("Authorization",author.auth())
            .contentType("application/json").content(json.writeValueAsString(Map.of("title",title,"description","A mystery","language","hi"))))
            .andExpect(status().isCreated()),"id");
        String studio="/api/v1/writer/books/"+book,base="/api/v1/reader";
        mvc.perform(put(studio+"/tags").header("Authorization",author.auth()).contentType("application/json")
            .content("{\"tags\":[\"mystery\",\"Mystery\"]}")).andExpect(status().isOk()).andExpect(jsonPath("$.tags.length()").value(1));
        mvc.perform(get(base+"/search/books").param("q",title).header("Authorization",reader.auth())).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(get(base+"/discovery/books").param("q",title).header("Authorization",reader.auth()))
            .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        String chapter=field(mvc.perform(post(studio+"/chapters").header("Authorization",author.auth()).contentType("application/json")
            .content("{\"title\":\"Start\",\"body\":\"Hello world\"}")).andExpect(status().isCreated()),"id");
        mvc.perform(post(studio+"/chapters/"+chapter+"/publish").header("Authorization",author.auth()).contentType("application/json")
            .content("{\"expectedRevision\":1}")).andExpect(status().isOk());
        mvc.perform(post(studio+"/publish").header("Authorization",author.auth())).andExpect(status().isOk());
        mvc.perform(get(base+"/search/books").param("q",title).header("Authorization",reader.auth()))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(book));
        mvc.perform(get(base+"/search/authors").param("q",author.handle()).header("Authorization",reader.auth()))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].handle").value(author.handle()));
        mvc.perform(put(base+"/discovery/preferences").header("Authorization",reader.auth()).contentType("application/json")
            .content("{\"languages\":[\"hi\"],\"tags\":[\"mystery\"],\"useFollowing\":true,\"hideStarted\":false,\"languageOnly\":true,\"timezone\":\"Asia/Kolkata\"}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.timezone").value("Asia/Kolkata"));
        mvc.perform(put("/api/v1/social/reader/follows/writer/"+author.handle()).header("Authorization",reader.auth()))
            .andExpect(status().isNoContent());
        mvc.perform(get(base+"/recommendations").header("Authorization",reader.auth()))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(book)).andExpect(jsonPath("$[0].score").value(9))
            .andExpect(jsonPath("$[0].matchedTags[0]").value("mystery")).andExpect(jsonPath("$[0].languageMatch").value(true))
            .andExpect(jsonPath("$[0].followedAuthor").value(true));
        String progress=json.writeValueAsString(Map.of("chapterId",chapter,"chapterRevision",1,"position",5,"expectedVersion",0));
        mvc.perform(put(base+"/progress/"+book).header("Authorization",reader.auth()).contentType("application/json").content(progress))
            .andExpect(status().isOk());
        mvc.perform(put(base+"/discovery/preferences").header("Authorization",reader.auth()).contentType("application/json")
            .content("{\"languages\":[\"hi\"],\"tags\":[\"mystery\"],\"useFollowing\":false,\"hideStarted\":true,\"languageOnly\":true,\"timezone\":\"Asia/Kolkata\"}"))
            .andExpect(status().isOk());
        mvc.perform(get(base+"/recommendations").header("Authorization",reader.auth()))
            .andExpect(status().isOk()).andExpect(jsonPath("$[?(@.id == '"+book+"')]").isEmpty());
        mvc.perform(get(base+"/discovery/preferences").header("Authorization",author.auth()))
            .andExpect(status().isOk()).andExpect(jsonPath("$.tags.length()").value(0));
        mvc.perform(get(base+"/discovery/books").param("tag","mystery").param("language","hi").param("author",author.handle()).header("Authorization",reader.auth()))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(book));
        mvc.perform(get(base+"/discovery/books").param("q","@"+author.handle()).param("sort","relevance").header("Authorization",reader.auth()))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(book));
        mvc.perform(get(base+"/discovery/facets").header("Authorization",reader.auth()))
            .andExpect(status().isOk()).andExpect(jsonPath("$.tags[?(@.name == 'mystery')]").isNotEmpty());
        mvc.perform(get(base+"/discovery/books").param("sort","trending").param("author",author.handle()).header("Authorization",reader.auth()))
            .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0)); // private progress does not count as a vote
        mvc.perform(put("/api/v1/social/reader/books/"+book+"/chapters/"+chapter+"/vote").header("Authorization",reader.auth()).contentType("application/json")
            .content("{\"anonymous\":true}")).andExpect(status().isOk());
        mvc.perform(get(base+"/discovery/books").param("sort","trending").param("tag","mystery").param("author",author.handle()).header("Authorization",reader.auth()))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(book)).andExpect(jsonPath("$[0].score").value(1));
        mvc.perform(get(base+"/discovery/books").param("sort","top").param("author",author.handle()).param("afterScore","1").param("afterId",book).header("Authorization",reader.auth()))
            .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(put(base+"/activity/settings").header("Authorization",reader.auth()).contentType("application/json")
            .content("{\"weeklyGoalDays\":8,\"timezone\":\"Asia/Kolkata\"}")).andExpect(status().isBadRequest());
        mvc.perform(put(base+"/activity/settings").header("Authorization",reader.auth()).contentType("application/json")
            .content("{\"weeklyGoalDays\":3,\"timezone\":\"Asia/Kolkata\"}")).andExpect(status().isOk()).andExpect(jsonPath("$.weeklyGoalDays").value(3));
        mvc.perform(get(base+"/discovery/preferences").header("Authorization",reader.auth()))
            .andExpect(status().isOk()).andExpect(jsonPath("$.tags[0]").value("mystery"));
        mvc.perform(get(base+"/activity").header("Authorization",reader.auth())).andExpect(status().isOk())
            .andExpect(jsonPath("$.settings.weeklyGoalDays").value(3)).andExpect(jsonPath("$.activeDaysThisWeek").value(1))
            .andExpect(jsonPath("$.booksWithProgress").value(1)).andExpect(jsonPath("$.streak.totalDays").value(1));
        mvc.perform(get(base+"/activity").header("Authorization",author.auth())).andExpect(status().isOk())
            .andExpect(jsonPath("$.booksWithProgress").value(0)).andExpect(jsonPath("$.settings.weeklyGoalDays").value(0))
            .andExpect(jsonPath("$.streak.totalDays").value(0));
        mvc.perform(get(base+"/activity")).andExpect(status().isUnauthorized());
        mvc.perform(get(base+"/streak").header("Authorization",reader.auth())).andExpect(status().isOk()).andExpect(jsonPath("$.currentDays").value(1));
        mvc.perform(get(base+"/streak").header("Authorization",author.auth())).andExpect(jsonPath("$.totalDays").value(0));
        String today=LocalDate.now(ZoneOffset.UTC).toString();
        mvc.perform(get(studio+"/analytics").param("from",today).param("to",today).header("Authorization",author.auth()))
            .andExpect(status().isOk()).andExpect(jsonPath("$.lowSampleSuppressed").value(true)).andExpect(jsonPath("$.uniqueReaders").doesNotExist());
        mvc.perform(get(studio+"/analytics").param("from",today).param("to",today).header("Authorization",reader.auth()))
            .andExpect(status().isNotFound());
        mvc.perform(delete(base+"/streak").header("Authorization",reader.auth())).andExpect(status().isNoContent());
        mvc.perform(get(base+"/streak").header("Authorization",reader.auth())).andExpect(jsonPath("$.totalDays").value(0));
    }
    @Test void chapterReachPrivacyAndHistoryDeletion()throws Exception{
        User author=user();
        String book=field(mvc.perform(post("/api/v1/writer/books").header("Authorization",author.auth())
            .contentType("application/json").content("{\"title\":\"Cohort story\",\"description\":\"\",\"language\":\"en\"}"))
            .andExpect(status().isCreated()),"id");
        String studio="/api/v1/writer/books/"+book;
        var ids=new java.util.ArrayList<String>();
        for(String title:java.util.List.of("Opening","Second")){
            String chapter=field(mvc.perform(post(studio+"/chapters").header("Authorization",author.auth()).contentType("application/json")
                .content(json.writeValueAsString(Map.of("title",title,"body","Hello world")))).andExpect(status().isCreated()),"id");
            ids.add(chapter);
            mvc.perform(post(studio+"/chapters/"+chapter+"/publish").header("Authorization",author.auth()).contentType("application/json")
                .content("{\"expectedRevision\":1}")).andExpect(status().isOk());
        }
        mvc.perform(post(studio+"/publish").header("Authorization",author.auth())).andExpect(status().isOk());
        var readers=new java.util.ArrayList<User>();
        String path="/api/v1/reader/progress/"+book;
        for(int i=0;i<5;i++){
            User reader=user();readers.add(reader);
            mvc.perform(put(path).header("Authorization",reader.auth()).contentType("application/json")
                .content(json.writeValueAsString(Map.of("chapterId",ids.get(0),"chapterRevision",1,"position",5,"expectedVersion",0))))
                .andExpect(status().isOk());
            if(i<4)mvc.perform(put(path).header("Authorization",reader.auth()).contentType("application/json")
                .content(json.writeValueAsString(Map.of("chapterId",ids.get(1),"chapterRevision",1,"position",5,"expectedVersion",1))))
                .andExpect(status().isOk());
        }
        mvc.perform(put(path).header("Authorization",author.auth()).contentType("application/json")
            .content(json.writeValueAsString(Map.of("chapterId",ids.get(1),"chapterRevision",1,"position",5,"expectedVersion",0))))
            .andExpect(status().isOk());
        String today=LocalDate.now(ZoneOffset.UTC).toString(),analytics=studio+"/analytics/chapters";
        mvc.perform(get(analytics).param("from",today).param("to",today).header("Authorization",author.auth()))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].uniqueReaders").value(5))
            .andExpect(jsonPath("$[0].cohortReachPercent").value(100))
            .andExpect(jsonPath("$[1].uniqueReaders").doesNotExist()).andExpect(jsonPath("$[1].cohortReachPercent").doesNotExist())
            .andExpect(jsonPath("$[0].accountId").doesNotExist());
        mvc.perform(get(analytics).param("from",today).param("to",today).header("Authorization",readers.getFirst().auth()))
            .andExpect(status().isNotFound());
        User last=readers.getLast();
        mvc.perform(put(path).header("Authorization",last.auth()).contentType("application/json")
            .content(json.writeValueAsString(Map.of("chapterId",ids.get(1),"chapterRevision",1,"position",5,"expectedVersion",1))))
            .andExpect(status().isOk());
        mvc.perform(get(analytics).param("from",today).param("to",today).param("afterOrdinal","1").header("Authorization",author.auth()))
            .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1)).andExpect(jsonPath("$[0].cohortReached").value(5))
            .andExpect(jsonPath("$[0].cohortReachPercent").value(100));
        mvc.perform(delete("/api/v1/reader/history/"+book).header("Authorization",last.auth())).andExpect(status().isNoContent());
        mvc.perform(get(analytics).param("from",today).param("to",today).header("Authorization",author.auth()))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].uniqueReaders").doesNotExist()).andExpect(jsonPath("$[1].cohortReached").doesNotExist());
    }

}
