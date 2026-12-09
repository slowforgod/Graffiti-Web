package kr.ac.khu.graffiti.doodle;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doReturn;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import kr.ac.khu.graffiti.auth.SessionUser;
import kr.ac.khu.graffiti.moderation.ModerationService;
import kr.ac.khu.graffiti.moderation.ModerationState;
import kr.ac.khu.graffiti.page.FreshPage;
import kr.ac.khu.graffiti.page.PageCommand;
import kr.ac.khu.graffiti.page.PageCommandProcessor;
import kr.ac.khu.graffiti.page.PageSnapshot;
import kr.ac.khu.graffiti.page.event.DoodlePublished;
import kr.ac.khu.graffiti.page.event.DoodleRemoved;
import kr.ac.khu.graffiti.page.event.OccupancyChanged;
import kr.ac.khu.graffiti.support.MutableClock;
import kr.ac.khu.graffiti.support.WebIntegrationTest;
import kr.ac.khu.graffiti.user.User;
import kr.ac.khu.graffiti.user.UserAccountService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestComponent;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Import;
import org.springframework.context.event.EventListener;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Editing one's own published drawing against MySQL (15-edit-doodle, D-57). */
@Import(EditDoodleIT.EventLog.class)
class EditDoodleIT extends WebIntegrationTest {

    private static final String CSRF_TOKEN = "test-csrf-token";
    // In chunk 0 only.
    private static final String FIRST = """
            {"kind": "DRAWING", "payload": {"v": 1, "strokes": [{"c": 3, "w": 8, "p": [10, 10, 60, 12]}]}}""";
    // Crosses the border of chunks 0 and 1 (x = 480).
    private static final String EDITED = """
            {"kind": "DRAWING", "payload": {"v": 1, "strokes": [{"c": 1, "w": 4, "p": [470, 10, 490, 12]},
             {"c": 2, "w": 4, "p": [475, 20, 476, 21]}]}}""";
    private static final String TEXT = """
            {"kind": "TEXT", "payload": {"v": 1, "text": "안녕", "c": 0, "size": 24, "x": 2000, "y": 900},
             "bbox": {"w": 48, "h": 33}}""";

    @Autowired
    private MockMvc mvc;

    @Autowired
    private MutableClock clock;

    @Autowired
    private ApplicationContext context;

    @Autowired
    private UserAccountService accounts;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private ObjectMapper json;

    @Autowired
    private PageCommandProcessor processor;

    @Autowired
    private EventLog events;

    @MockitoSpyBean
    private ModerationService moderation;

    private PageSnapshot page;
    private User author;
    private User other;

    @BeforeEach
    void startOnFreshPage() {
        page = FreshPage.start(context, clock);
        author = newUser();
        other = newUser();
        events.clear();
    }

    @Test
    void anEditReplacesTheDrawingWithANewOne() throws Exception {
        long old = publish(author, FIRST);
        jdbc.update("INSERT INTO doodle_like (doodle_id, user_id, created_at) VALUES (?, ?, ?)", old, other.getId(),
                LocalDateTime.now(ZoneOffset.UTC));
        int editedAlone = cellsOf(EDITED);
        events.clear();

        JsonNode body = read(edit(author, old, EDITED).andExpect(status().isCreated()));

        long id = Long.parseLong(body.at("/doodle/id").asText());
        assertThat(id).isNotEqualTo(old);
        assertThat(body.at("/doodle/payload/strokes").size()).isEqualTo(2);
        assertThat(body.at("/doodle/likes").asInt()).isZero();
        Map<String, Object> was = jdbc.queryForMap(
                "SELECT status, removed_by, replaced_by, removed_at IS NOT NULL AS stamped FROM doodle WHERE id = ?",
                old);
        assertThat(was).containsEntry("status", "DELETED").containsEntry("removed_by", author.getId())
                .containsEntry("replaced_by", id);
        assertThat(((Number) was.get("stamped")).intValue()).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT status FROM doodle WHERE id = ?", String.class, id))
                .isEqualTo("PUBLISHED");
        // The edit shows up first, then the old drawing goes from the chunks it was in.
        assertThat(events.received).hasSize(3);
        assertThat(events.received.get(0)).isInstanceOfSatisfying(DoodlePublished.class, e -> {
            assertThat(e.doodleId()).isEqualTo(id);
            assertThat(e.chunks()).containsExactly(0, 1);
        });
        assertThat(events.received.get(1)).isInstanceOfSatisfying(DoodleRemoved.class, e -> {
            assertThat(e.doodleId()).isEqualTo(old);
            assertThat(e.chunks()).containsExactly(0);
        });
        assertThat(events.received.get(2)).isInstanceOfSatisfying(OccupancyChanged.class, e -> {
            assertThat(e.set()).isNotEmpty();
            assertThat(e.clear()).isNotEmpty();
        });
        // Occupancy is the edit's alone (INV-12), and the chunk lookup has only the edit.
        assertThat(occupiedCells()).isEqualTo(editedAlone);
        JsonNode chunks = read(mvc.perform(get("/api/pages/{p}/doodles", page.id()).param("chunks", "0,1")));
        assertThat(chunks.get("doodles").findValuesAsText("id")).containsExactly(Long.toString(id));
        // Likes were for the old drawing and stay with its row.
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM doodle_like WHERE doodle_id = ?", Integer.class, old))
                .isEqualTo(1);
        JsonNode list = read(mvc.perform(get("/api/me/doodles").param("pageId", Long.toString(page.id()))
                .with(authentication(session(author)))));
        assertThat(list.get("doodles").findValuesAsText("id")).containsExactly(Long.toString(id));
    }

    @Test
    void anEditTakesAPostLikeANewOne() throws Exception {
        long old = publish(author, FIRST);
        events.clear();

        edit(author, old, EDITED, false).andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.error.code").value("COOLDOWN"));

        assertThat(statusOf(old)).isEqualTo("PUBLISHED");
        assertThat(events.received).isEmpty();
    }

    @Test
    void aRejectedEditLeavesTheDrawingAsItWas() throws Exception {
        long old = publish(author, FIRST);
        int before = occupiedCells();
        events.clear();
        doReturn(new ModerationService.Verdict(ModerationState.REJECTED, "{\"checks\": []}", "HATE"))
                .when(moderation).moderate(anyString(), any());

        edit(author, old, EDITED).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("MODERATION_REJECTED"))
                .andExpect(jsonPath("$.error.details.category").value("HATE"));

        assertThat(statusOf(old)).isEqualTo("PUBLISHED");
        assertThat(occupiedCells()).isEqualTo(before);
        assertThat(events.received).isEmpty();
        long stored = jdbc.queryForObject("SELECT MAX(id) FROM doodle WHERE author_id = ?", Long.class,
                author.getId());
        assertThat(statusOf(stored)).isEqualTo("REJECTED");
        // The post is used up, as for any rejection (D-12).
        assertThat(jdbc.queryForObject("SELECT last_posted_at IS NOT NULL FROM users WHERE id = ?", Boolean.class,
                author.getId())).isTrue();
    }

    @Test
    void aHeldEditLeavesTheDrawingAsItWas() throws Exception {
        long old = publish(author, FIRST);
        events.clear();
        doReturn(new ModerationService.Verdict(ModerationState.HELD, null, null))
                .when(moderation).moderate(anyString(), any());

        edit(author, old, EDITED).andExpect(status().isAccepted()).andExpect(jsonPath("$.held").value(true));

        assertThat(statusOf(old)).isEqualTo("PUBLISHED");
        assertThat(events.received).isEmpty();
    }

    @Test
    void onlyTheAuthorsOwnPublishedDrawingOfThisPageCanBeEdited() throws Exception {
        long old = publish(author, FIRST);
        long text = publish(author, TEXT);

        edit(other, old, EDITED).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("FORBIDDEN"));
        edit(author, Long.MAX_VALUE, EDITED).andExpect(status().isNotFound());
        edit(author, text, EDITED).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.details.field").value("doodleId"))
                .andExpect(jsonPath("$.error.details.reason").value("not_editable"));
        edit(author, old, TEXT).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.details.field").value("kind"));
        edit(author, old, "{\"kind\": \"DRAWING\", \"payload\": {\"v\": 1, \"strokes\": []}, \"userId\": 1}")
                .andExpect(status().isBadRequest());
        mvc.perform(put("/api/pages/{p}/doodles/{id}", page.id(), old).with(authentication(session(author)))
                .contentType(MediaType.APPLICATION_JSON).content(EDITED))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.error.code").value("CSRF_INVALID"));
        mvc.perform(withCsrf(put("/api/pages/{p}/doodles/{id}", page.id(), old))
                .contentType(MediaType.APPLICATION_JSON).content(EDITED)).andExpect(status().isUnauthorized());
        assertThat(statusOf(old)).isEqualTo("PUBLISHED");

        mvc.perform(withCsrf(delete("/api/doodles/{id}", old)).with(authentication(session(author))))
                .andExpect(status().isNoContent());
        edit(author, old, EDITED).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("STATE_CONFLICT"));
    }

    @Test
    void aDrawingDeletedDuringTheCheckRefusesTheEditAndGivesThePostBack() throws Exception {
        long old = publish(author, FIRST);
        long before = jdbc.queryForObject("SELECT COUNT(*) FROM doodle", Long.class);
        events.clear();
        doAnswer(call -> {
            // Another tab of the author deletes the drawing while the edit is being checked.
            mvc.perform(withCsrf(delete("/api/doodles/{id}", old)).with(authentication(session(author))))
                    .andExpect(status().isNoContent());
            return call.callRealMethod();
        }).when(moderation).moderate(anyString(), any());

        edit(author, old, EDITED).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("STATE_CONFLICT"));

        // The new row was rolled back with the conflict, and the post is given back (D-28).
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM doodle", Long.class)).isEqualTo(before);
        assertThat(jdbc.queryForObject("SELECT last_posted_at IS NULL FROM users WHERE id = ?", Boolean.class,
                author.getId())).isTrue();
        assertThat(events.received).noneMatch(DoodlePublished.class::isInstance);
        assertThat(occupiedCells()).isZero();
    }

    @Test
    void bannedAuthorsCannotEdit() throws Exception {
        long old = publish(author, FIRST);
        jdbc.update("UPDATE users SET banned_at = ? WHERE id = ?", LocalDateTime.now(ZoneOffset.UTC), author.getId());

        edit(author, old, EDITED).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("BANNED"));
        assertThat(statusOf(old)).isEqualTo("PUBLISHED");
    }

    @Test
    void aDrawingOfAnEndedPageCannotBeEdited() throws Exception {
        long old = publish(author, FIRST);
        PageSnapshot ended = page;
        page = FreshPage.start(context, clock);

        jdbc.update("UPDATE users SET last_posted_at = NULL WHERE id = ?", author.getId());
        mvc.perform(withCsrf(put("/api/pages/{p}/doodles/{id}", ended.id(), old)).with(authentication(session(author)))
                .contentType(MediaType.APPLICATION_JSON).content(EDITED))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("PAGE_ENDED"));
        edit(author, old, EDITED).andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("PAGE_ENDED"));
        assertThat(statusOf(old)).isEqualTo("PUBLISHED");
    }

    // --- helpers ---

    private long publish(User user, String body) throws Exception {
        jdbc.update("UPDATE users SET last_posted_at = NULL WHERE id = ?", user.getId());
        mvc.perform(withCsrf(post("/api/pages/{p}/doodles", page.id())).with(authentication(session(user)))
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isCreated());
        return jdbc.queryForObject("SELECT MAX(id) FROM doodle WHERE author_id = ?", Long.class, user.getId());
    }

    private ResultActions edit(User user, long id, String body) throws Exception {
        return edit(user, id, body, true);
    }

    private ResultActions edit(User user, long id, String body, boolean freshPost) throws Exception {
        if (freshPost) {
            jdbc.update("UPDATE users SET last_posted_at = NULL WHERE id = ?", user.getId());
        }
        return mvc.perform(withCsrf(put("/api/pages/{p}/doodles/{id}", page.id(), id))
                .with(authentication(session(user))).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    // How many cells the drawing `body` alone covers (D-14).
    private int cellsOf(String body) throws Exception {
        String payload = json.readTree(body).get("payload").toString();
        return (int) java.util.Arrays.stream(StoredFootprint.of("DRAWING", payload, 0, 0, 0, 0, page.geometry(), json)
                .cells()).distinct().count();
    }

    private int occupiedCells() {
        byte[] bitmap = processor.submit(new PageCommand.GetMinimap(page.id())).join().bitmap();
        int n = 0;
        for (byte b : bitmap) {
            n += Integer.bitCount(b & 0xFF);
        }
        return n;
    }

    private String statusOf(long id) {
        return jdbc.queryForObject("SELECT status FROM doodle WHERE id = ?", String.class, id);
    }

    private User newUser() {
        User user = accounts.loginOrRegister("sub-" + UUID.randomUUID(), "e-" + UUID.randomUUID() + "@khu.ac.kr", true);
        accounts.consent(user.getId());
        return user;
    }

    private JsonNode read(ResultActions result) throws Exception {
        return json.readTree(result.andReturn().getResponse().getContentAsString());
    }

    private static MockHttpServletRequestBuilder withCsrf(MockHttpServletRequestBuilder request) {
        return request.cookie(new Cookie("XSRF-TOKEN", CSRF_TOKEN)).header("X-XSRF-TOKEN", CSRF_TOKEN);
    }

    private static UsernamePasswordAuthenticationToken session(User user) {
        return UsernamePasswordAuthenticationToken.authenticated(new SessionUser(user.getId()), null,
                List.of(new SimpleGrantedAuthority("ROLE_USER")));
    }

    @TestComponent
    static class EventLog {

        final List<Object> received = new CopyOnWriteArrayList<>();

        @EventListener({DoodlePublished.class, DoodleRemoved.class, OccupancyChanged.class})
        void on(Object event) {
            received.add(event);
        }

        void clear() {
            received.clear();
        }
    }
}
