package kr.ac.khu.graffiti.wish;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import java.time.Duration;
import kr.ac.khu.graffiti.user.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/** The wish admin API (christmas API.md §4–§5, W-10, W-11; 19 AC-39..AC-43). */
class WishAdminIT extends WishWebTest {

    private User admin;

    @BeforeEach
    void anAdmin() {
        admin = admin();
    }

    // AC-42.
    @Test
    void listsByLastChangeWithSearchAndTheEditedMark() throws Exception {
        User user = guest();
        String old = created(user, "취업하기 100%");
        clock.advance(Duration.ofSeconds(1));
        String middle = created(user, "건강하기");
        clock.advance(Duration.ofSeconds(1));
        String newest = created(guest(), "여행 가기");
        clock.advance(Duration.ofSeconds(1));
        edit(user, old, "취업하기 꼭 100%").andExpect(status().isOk());

        list("").andExpect(jsonPath("$.total").value(3))
                .andExpect(jsonPath("$.size").value(20))
                .andExpect(jsonPath("$.wishes[0].id").value(old))
                .andExpect(jsonPath("$.wishes[0].edited").value(true))
                .andExpect(jsonPath("$.wishes[1].id").value(newest))
                .andExpect(jsonPath("$.wishes[1].edited").value(false))
                .andExpect(jsonPath("$.wishes[2].id").value(middle));

        list("취업").andExpect(jsonPath("$.total").value(1)).andExpect(jsonPath("$.wishes[0].id").value(old));
        // SEC-01, AC-37: % and _ are letters, and quotes are just text.
        list("100%").andExpect(jsonPath("$.total").value(1));
        list("%").andExpect(jsonPath("$.total").value(1));
        list("_").andExpect(jsonPath("$.total").value(0));
        list("' OR 1=1 --").andExpect(jsonPath("$.total").value(0));
    }

    // AC-43.
    @Test
    void hidesAndRestoresAndKeepsARecord() throws Exception {
        String id = created(guest(), "숨길 소원");
        clock.advance(Duration.ofSeconds(1));
        mvc.perform(as(admin, withCsrf(post("/api/admin/wishes/" + id + "/hide")))).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("HIDDEN"));
        mvc.perform(get("/api/wishes")).andExpect(jsonPath("$.count").value(0));
        mvc.perform(as(admin, withCsrf(post("/api/admin/wishes/" + id + "/hide")))).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("STATE_CONFLICT"));
        clock.advance(Duration.ofSeconds(1));
        mvc.perform(as(admin, withCsrf(post("/api/admin/wishes/" + id + "/restore")))).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"));
        mvc.perform(as(admin, withCsrf(post("/api/admin/wishes/" + id + "/restore")))).andExpect(status().isConflict());
        mvc.perform(get("/api/wishes")).andExpect(jsonPath("$.count").value(1));

        String email = jdbc.queryForObject("SELECT email FROM users WHERE id = ?", String.class, admin.getId());
        mvc.perform(as(admin, get("/api/admin/wishes/" + id + "/actions"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.actions.length()").value(2))
                .andExpect(jsonPath("$.actions[0].action").value("HIDE"))
                .andExpect(jsonPath("$.actions[0].actor").value(email))
                .andExpect(jsonPath("$.actions[1].action").value("RESTORE"));
        mvc.perform(as(admin, withCsrf(post("/api/admin/wishes/999999999/hide")))).andExpect(status().isNotFound());
    }

    @Test
    void twoAdminsHidingAtOnceGiveOneConflict() throws Exception {
        String id = created(guest(), "동시에");
        User other = admin();
        int ok = 0;
        int conflict = 0;
        for (User who : new User[] {admin, other}) {
            int code = mvc.perform(as(who, withCsrf(post("/api/admin/wishes/" + id + "/hide"))))
                    .andReturn().getResponse().getStatus();
            ok += code == 200 ? 1 : 0;
            conflict += code == 409 ? 1 : 0;
        }
        assertThat(ok).isEqualTo(1);
        assertThat(conflict).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM wish_action", Integer.class)).isEqualTo(1);
    }

    // AC-41: only hanging wishes, only number and text.
    @Test
    void exportsNumbersAndTextOfHangingWishes() throws Exception {
        String a = created(guest(), "가족 건강");
        hide(created(guest(), "숨긴 것"));
        String b = created(guest(), "<script>alert(1)</script>");
        String body = mvc.perform(as(admin, get("/api/admin/wishes/export"))).andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition",
                        org.hamcrest.Matchers.matchesPattern("attachment; filename=\"wishes-\\d{8}-\\d{4}\\.json\"")))
                .andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        JsonNode doc = json.readTree(body);
        assertThat(doc.get("format").asText()).isEqualTo("wish-export/1");
        assertThat(doc.get("count").asInt()).isEqualTo(2);
        assertThat(doc.get("exportedAt").asText()).isEqualTo(clock.instant().toString());
        assertThat(doc.get("wishes").get(0).get("id").asText()).isEqualTo(a);
        assertThat(doc.get("wishes").get(1).get("text").asText()).isEqualTo("<script>alert(1)</script>");
        assertThat(doc.get("wishes").get(1).get("id").asText()).isEqualTo(b);
        assertThat(doc.get("wishes").get(0).fieldNames()).toIterable().containsExactly("id", "text");
        assertThat(doc.fieldNames()).toIterable().containsExactly("format", "exportedAt", "count", "wishes");
    }

    // AC-39, AC-40.
    @Test
    void previewsThenPublishesAKeywordResultAndKeepsTheLastGoodOne() throws Exception {
        User hanging = guest();
        created(hanging, "삼성 들어가기");
        String good = """
                {"format":"wish-keywords/1","asOf":"2026-12-19T15:00:00Z","total":3,
                 "keywords":[{"keyword":"건강","count":1},{"keyword":"취업","count":2}]}""";
        upload("/preview", good).andExpect(status().isOk())
                .andExpect(jsonPath("$.report.keywords[0].keyword").value("취업"));
        mvc.perform(as(hanging, get("/api/wishes/keywords"))).andExpect(jsonPath("$.report").isEmpty());

        upload("", good).andExpect(status().isCreated()).andExpect(jsonPath("$.report.total").value(3));
        mvc.perform(as(hanging, get("/api/wishes/keywords")))
                .andExpect(jsonPath("$.report.asOf").value("2026-12-19T15:00:00Z"))
                .andExpect(jsonPath("$.report.keywords[0].keyword").value("취업"))
                .andExpect(jsonPath("$.report.keywords[0].count").value(2));

        upload("", good.replace("\"count\":2", "\"count\":4")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("WISH_KEYWORDS_INVALID"))
                .andExpect(jsonPath("$.error.details.field").value("keywords[1].count"));
        upload("", "{".repeat(70_000)).andExpect(status().isPayloadTooLarge());
        mvc.perform(as(hanging, get("/api/wishes/keywords")))
                .andExpect(jsonPath("$.report.keywords[0].count").value(2));

        upload("", good.replace("\"count\":2", "\"count\":3")).andExpect(status().isCreated());
        mvc.perform(as(hanging, get("/api/wishes/keywords")))
                .andExpect(jsonPath("$.report.keywords[0].count").value(3));
    }

    private ResultActions list(String q) throws Exception {
        return mvc.perform(as(admin, get("/api/admin/wishes")).param("q", q)).andExpect(status().isOk());
    }

    private ResultActions upload(String suffix, String body) throws Exception {
        return mvc.perform(as(admin, withCsrf(post("/api/admin/wishes/keywords" + suffix)))
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }
}
