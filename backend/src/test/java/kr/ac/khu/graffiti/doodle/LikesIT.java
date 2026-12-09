package kr.ac.khu.graffiti.doodle;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.servlet.http.Cookie;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import kr.ac.khu.graffiti.auth.SessionUser;
import kr.ac.khu.graffiti.page.FreshPage;
import kr.ac.khu.graffiti.page.PageSnapshot;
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
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Likes against MySQL (14-likes, D-49): one per person, taken back with unlike, counted on the canvas. */
@Import(LikesIT.Changes.class)
class LikesIT extends WebIntegrationTest {

    private static final String CSRF_TOKEN = "test-csrf-token";
    // Crosses the border of chunks 0 and 1 (x = 480).
    private static final String ACROSS = """
            {"kind": "DRAWING", "payload": {"v": 1, "strokes": [{"c": 3, "w": 8, "p": [470, 10, 490, 12]}]}}""";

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
    private Changes changes;

    private PageSnapshot page;
    private User author;
    private User fan;
    private long doodle;

    @BeforeEach
    void startOnFreshPage() throws Exception {
        page = FreshPage.start(context, clock);
        author = newUser();
        fan = newUser();
        doodle = publish(author, ACROSS);
        changes.clear();
    }

    @Test
    void aPersonLikesADoodleOnceAndTheCountGoesToItsChunks() throws Exception {
        like(fan).andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(Long.toString(doodle)))
                .andExpect(jsonPath("$.likes").value(1))
                .andExpect(jsonPath("$.liked").value(true));
        // Liking again keeps one like and tells nobody.
        like(fan).andExpect(status().isOk()).andExpect(jsonPath("$.likes").value(1));
        // The author may like their own doodle too.
        like(author).andExpect(status().isOk()).andExpect(jsonPath("$.likes").value(2));

        assertThat(rows()).isEqualTo(2);
        assertThat(changes.events).extracting(DoodleLikesChanged::likes).containsExactly(1, 2);
        assertThat(changes.events.get(0).chunks()).containsExactly(0, 1);
        assertThat(changes.events.get(0).pageId()).isEqualTo(page.id());
        mvc.perform(get("/api/pages/{p}/doodles", page.id()).param("chunks", "0,1"))
                .andExpect(jsonPath("$.doodles[0].likes").value(2))
                .andExpect(jsonPath("$.doodles[0].likers").doesNotExist());
    }

    @Test
    void theTopListHasTheMostLikedDoodlesFirstUpToFiveAndNoneWithoutLikes() throws Exception {
        List<Long> others = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            others.add(publish(author, ACROSS));
        }
        // doodle: 3 likes; others[0]: 2; others[1..4]: 1 each; others[5]: none.
        User third = newUser();
        like(fan);
        like(author);
        like(third);
        likeAs(fan, others.get(0));
        likeAs(third, others.get(0));
        for (int i = 1; i <= 4; i++) {
            likeAs(fan, others.get(i));
        }
        // Taken off the canvas: left out even with likes.
        long removed = publish(author, ACROSS);
        likeAs(fan, removed);
        likeAs(third, removed);
        likeAs(author, removed);
        likeAs(other(), removed);
        jdbc.update("UPDATE doodle SET status = 'DELETED' WHERE id = ?", removed);

        mvc.perform(get("/api/pages/{p}/doodles/top", page.id()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pageId").value(Long.toString(page.id())))
                .andExpect(jsonPath("$.doodles.length()").value(5))
                .andExpect(jsonPath("$.doodles[0].id").value(Long.toString(doodle)))
                .andExpect(jsonPath("$.doodles[0].likes").value(3))
                .andExpect(jsonPath("$.doodles[0].payload.strokes").exists())
                .andExpect(jsonPath("$.doodles[1].id").value(Long.toString(others.get(0))))
                .andExpect(jsonPath("$.doodles[1].likes").value(2))
                // Ties go to the older doodle.
                .andExpect(jsonPath("$.doodles[2].id").value(Long.toString(others.get(1))))
                .andExpect(jsonPath("$.doodles[4].id").value(Long.toString(others.get(3))))
                .andExpect(jsonPath("$.doodles[0].author").doesNotExist());
        mvc.perform(get("/api/pages/{p}/doodles/top", page.id() + 1000))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("PAGE_ENDED"));
    }

    @Test
    void theTopListIsEmptyWithoutLikes() throws Exception {
        mvc.perform(get("/api/pages/{p}/doodles/top", page.id()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.doodles").isEmpty());
    }

    @Test
    void unlikeTakesTheLikeBack() throws Exception {
        like(fan).andExpect(status().isOk());

        unlike(fan).andExpect(status().isOk())
                .andExpect(jsonPath("$.likes").value(0))
                .andExpect(jsonPath("$.liked").value(false));
        unlike(fan).andExpect(status().isOk()).andExpect(jsonPath("$.likes").value(0));

        assertThat(rows()).isZero();
        assertThat(changes.events).extracting(DoodleLikesChanged::likes).containsExactly(1, 0);
    }

    @Test
    void myLikesListsTheDoodlesOnTheCanvasThatILike() throws Exception {
        long other = publish(author, ACROSS);
        like(fan).andExpect(status().isOk());

        mvc.perform(get("/api/me/likes").param("pageId", Long.toString(page.id())).with(authentication(session(fan))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pageId").value(Long.toString(page.id())))
                .andExpect(jsonPath("$.doodleIds.length()").value(1))
                .andExpect(jsonPath("$.doodleIds[0]").value(Long.toString(doodle)));
        assertThat(other).isNotEqualTo(doodle);

        // A doodle taken off the canvas leaves the list.
        jdbc.update("UPDATE doodle SET status = 'DELETED' WHERE id = ?", doodle);
        mvc.perform(get("/api/me/likes").param("pageId", Long.toString(page.id())).with(authentication(session(fan))))
                .andExpect(jsonPath("$.doodleIds").isEmpty());
        mvc.perform(get("/api/me/likes").param("pageId", Long.toString(page.id())))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/me/likes").param("pageId", Long.toString(page.id() + 1000))
                .with(authentication(session(fan))))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("PAGE_ENDED"));
    }

    @Test
    void likingNeedsAnAuthorTheCsrfTokenAndADoodleOnTheCanvasOfTheCurrentPage() throws Exception {
        mvc.perform(put("/api/doodles/{id}/like", doodle).with(authentication(session(fan))))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.error.code").value("CSRF_INVALID"));
        mvc.perform(withCsrf(put("/api/doodles/{id}/like", doodle))).andExpect(status().isUnauthorized());
        User fresh = accounts.loginOrRegister("sub-" + UUID.randomUUID(), "n-" + UUID.randomUUID() + "@khu.ac.kr", true);
        like(fresh).andExpect(status().isForbidden()).andExpect(jsonPath("$.error.code").value("CONSENT_REQUIRED"));
        jdbc.update("UPDATE users SET banned_at = ? WHERE id = ?", LocalDateTime.now(ZoneOffset.UTC), fan.getId());
        like(fan).andExpect(status().isForbidden()).andExpect(jsonPath("$.error.code").value("BANNED"));

        User viewer = newUser();
        mvc.perform(withCsrf(put("/api/doodles/{id}/like", Long.MAX_VALUE)).with(authentication(session(viewer))))
                .andExpect(status().isNotFound());
        mvc.perform(withCsrf(put("/api/doodles/{id}/like", "x1")).with(authentication(session(viewer))))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.details.field").value("doodleId"));
        jdbc.update("UPDATE doodle SET status = 'HIDDEN' WHERE id = ?", doodle);
        like(viewer).andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("STATE_CONFLICT"));
        jdbc.update("UPDATE doodle SET status = 'PUBLISHED' WHERE id = ?", doodle);

        page = FreshPage.start(context, clock);
        like(viewer).andExpect(status().isConflict()).andExpect(jsonPath("$.error.code").value("PAGE_ENDED"));
        assertThat(rows()).isZero();
        assertThat(changes.events).isEmpty();
    }

    private ResultActions like(User user) throws Exception {
        return mvc.perform(withCsrf(put("/api/doodles/{id}/like", doodle)).with(authentication(session(user))));
    }

    private void likeAs(User user, long id) throws Exception {
        mvc.perform(withCsrf(put("/api/doodles/{id}/like", id)).with(authentication(session(user))))
                .andExpect(status().isOk());
    }

    private User other() {
        return newUser();
    }

    private ResultActions unlike(User user) throws Exception {
        return mvc.perform(withCsrf(delete("/api/doodles/{id}/like", doodle)).with(authentication(session(user))));
    }

    private int rows() {
        Integer n = jdbc.queryForObject("SELECT COUNT(*) FROM doodle_like WHERE doodle_id = ?", Integer.class, doodle);
        return n == null ? 0 : n;
    }

    private long publish(User user, String body) throws Exception {
        jdbc.update("UPDATE users SET last_posted_at = NULL WHERE id = ?", user.getId());
        mvc.perform(withCsrf(post("/api/pages/{p}/doodles", page.id())).with(authentication(session(user)))
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isCreated());
        return jdbc.queryForObject("SELECT MAX(id) FROM doodle WHERE author_id = ?", Long.class, user.getId());
    }

    private User newUser() {
        User user = accounts.loginOrRegister("sub-" + UUID.randomUUID(), "l-" + UUID.randomUUID() + "@khu.ac.kr", true);
        accounts.consent(user.getId());
        return user;
    }

    private static MockHttpServletRequestBuilder withCsrf(MockHttpServletRequestBuilder request) {
        return request.cookie(new Cookie("XSRF-TOKEN", CSRF_TOKEN)).header("X-XSRF-TOKEN", CSRF_TOKEN);
    }

    private static UsernamePasswordAuthenticationToken session(User user) {
        return UsernamePasswordAuthenticationToken.authenticated(new SessionUser(user.getId()), null,
                List.of(new SimpleGrantedAuthority("ROLE_USER")));
    }

    @TestComponent
    static class Changes {

        final List<DoodleLikesChanged> events = new CopyOnWriteArrayList<>();

        @EventListener
        void on(DoodleLikesChanged event) {
            events.add(event);
        }

        void clear() {
            events.clear();
        }
    }
}
