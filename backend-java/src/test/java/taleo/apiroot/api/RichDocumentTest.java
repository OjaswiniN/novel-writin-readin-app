package taleo.apiroot.api;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.*;
import javax.imageio.ImageIO;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class RichDocumentTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    record User(String auth,String handle) {}
    private User user()throws Exception {
        String name="user_"+UUID.randomUUID().toString().replace("-","").substring(0,20);
        String auth="Bearer "+field(mvc.perform(post("/api/v1/auth/register").contentType("application/json")
            .content(json.writeValueAsString(Map.of("loginName",name,"password","correct-horse-battery"))))
            .andExpect(status().isCreated()),"token");
        mvc.perform(put("/api/v1/profiles/writer").header("Authorization",auth).contentType("application/json")
            .content(json.writeValueAsString(Map.of("handle",name,"displayName",name,"bio","")))).andExpect(status().isOk());
        return new User(auth,name);
    }
    private String field(ResultActions r,String key)throws Exception{
        return json.readTree(r.andReturn().getResponse().getContentAsString()).get(key).asText();
    }
    @Test void protectedImagesAndPublishedRichRevision()throws Exception{
        User owner=user(),reader=user();
        String book=field(mvc.perform(post("/api/v1/writer/books").header("Authorization",owner.auth()).contentType("application/json")
            .content("{\"title\":\"Book\",\"description\":\"Story\",\"language\":\"en\"}")).andExpect(status().isCreated()),"id");
        String studio="/api/v1/writer/books/"+book,publicBook="/api/v1/reader/books/"+book;
        String chapter=field(mvc.perform(post(studio+"/chapters").header("Authorization",owner.auth()).contentType("application/json")
            .content("{\"title\":\"Chapter\",\"body\":\"Initial text\"}")).andExpect(status().isCreated()),"id");
        String writer=studio+"/chapters/"+chapter,publicChapter=publicBook+"/chapters/"+chapter;
        ByteArrayOutputStream bytes=new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(2,2,BufferedImage.TYPE_INT_RGB),"png",bytes);
        MockMultipartFile png=new MockMultipartFile("file","image.png","image/png",bytes.toByteArray());
        String image=field(mvc.perform(multipart(studio+"/media").file(png).header("Authorization",owner.auth()))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.mimeType").value("image/png")),"id");
        mvc.perform(multipart(studio+"/media").file(new MockMultipartFile("file","wrong.png","image/png","not an image".getBytes()))
            .header("Authorization",owner.auth())).andExpect(status().isUnsupportedMediaType());
        mvc.perform(get(studio+"/media/"+image).header("Authorization",reader.auth())).andExpect(status().isNotFound());
        mvc.perform(put(studio+"/cover").header("Authorization",owner.auth()).contentType("application/json")
            .content(json.writeValueAsString(Map.of("mediaId",image)))).andExpect(status().isNoContent());
        mvc.perform(get(publicBook+"/cover").header("Authorization",reader.auth())).andExpect(status().isNotFound());
        var text=Map.of("kind","PARAGRAPH","spans",List.of(Map.of("text","Formatted text","marks",List.of("BOLD"))));
        var pic=Map.of("kind","IMAGE","spans",List.of(),"assetId",image,"alt","Illustration");
        var doc=Map.of("schemaVersion",1,"blocks",List.of(text,pic),"backgroundAssetId",image);
        String rich=json.writeValueAsString(Map.of("expectedRevision",1,"title","Rich title","document",doc));
        mvc.perform(put(writer+"/rich-draft").header("Authorization",owner.auth()).contentType("application/json").content(rich))
            .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(2)).andExpect(jsonPath("$.document.blocks[0].spans[0].marks[0]").value("BOLD"));
        mvc.perform(put(writer+"/draft").header("Authorization",owner.auth()).contentType("application/json")
            .content("{\"expectedRevision\":2,\"title\":\"Legacy\",\"body\":\"Lost styles\"}")).andExpect(status().isConflict());
        mvc.perform(get(publicChapter+"/media/"+image).header("Authorization",reader.auth())).andExpect(status().isNotFound());
        mvc.perform(post(writer+"/publish").header("Authorization",owner.auth()).contentType("application/json")
            .content("{\"expectedRevision\":2}")).andExpect(status().isOk());
        mvc.perform(post(studio+"/publish").header("Authorization",owner.auth())).andExpect(status().isOk());
        mvc.perform(get(publicChapter+"/rich").header("Authorization",reader.auth())).andExpect(status().isOk())
            .andExpect(jsonPath("$.document.blocks[1].assetId").value(image));
        mvc.perform(get(publicChapter).header("Authorization",reader.auth())).andExpect(jsonPath("$.body").value("Formatted text\n"));
        mvc.perform(get(publicChapter+"/media/"+image).header("Authorization",reader.auth())).andExpect(status().isOk())
            .andExpect(content().contentType("image/png")).andExpect(content().bytes(bytes.toByteArray()));
        mvc.perform(get(publicBook+"/cover").header("Authorization",reader.auth())).andExpect(status().isOk());
        mvc.perform(delete(studio+"/media/"+image).header("Authorization",owner.auth())).andExpect(status().isConflict());
        mvc.perform(post(studio+"/unpublish").header("Authorization",owner.auth())).andExpect(status().isOk());
        mvc.perform(get(publicChapter+"/media/"+image).header("Authorization",reader.auth())).andExpect(status().isNotFound());
    }
}
