package kr.ac.khu.graffiti.feedback;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.servlet.http.Cookie;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import kr.ac.khu.graffiti.auth.SessionUser;
import kr.ac.khu.graffiti.support.MutableClock;
import kr.ac.khu.graffiti.support.WebIntegrationTest;
import kr.ac.khu.graffiti.user.User;
import kr.ac.khu.graffiti.user.UserAccountService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** "피드백 to 기획자" against MySQL (17-feedback, D-64): anyone answers, only admins read, nothing ties it to a person. */
class FeedbackIT extends WebIntegrationTest {

    private static final String CSRF_TOKEN = "test-csrf-token";

    @Autowired
    private MockMvc mvc;

    @Autowired
    private MutableClock clock;

    @Autowired
    private UserAccountService accounts;

    @Autowired
    private JdbcTemplate jdbc;

    @BeforeEach
    void emptyTablesAndANewSecond() {
        jdbc.update("DELETE FROM feedback_choice");
        jdbc.update("DELETE FROM feedback");
        clock.advance(Duration.ofSeconds(5));
    }

    @Test
    void aSignedOutVisitorAnswersAndOnlyWhetherTheyWereSignedInIsKept() throws Exception {
        send(null, """
                {"question": "why-no-doodle", "choices": ["other", "too-many-eyes"], "other": "  그릴 게 없어요 "}""")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isString());

        Map<String, Object> row = jdbc.queryForMap("SELECT * FROM feedback");
        assertThat(row).containsEntry("question", "why-no-doodle").containsEntry("other_text", "그릴 게 없어요")
                .containsEntry("signed_in", false);
        // No column names a person (D-64).
        assertThat(row.keySet()).containsExactlyInAnyOrder("id", "question", "other_text", "signed_in", "created_at");
        assertThat(jdbc.queryForList("SELECT choice FROM feedback_choice ORDER BY choice", String.class))
                .containsExactly("other", "too-many-eyes");
    }

    @Test
    void aSignedInUserIsCountedAsSignedInEvenBannedOrBeforeConsent() throws Exception {
        User fresh = accounts.loginOrRegister("sub-" + UUID.randomUUID(), "f-" + UUID.randomUUID() + "@khu.ac.kr", true);
        send(fresh, """
                {"question": "why-no-doodle", "choices": ["no-need"]}""").andExpect(status().isCreated());

        assertThat(jdbc.queryForObject("SELECT signed_in FROM feedback", Boolean.class)).isTrue();
        assertThat(jdbc.queryForObject("SELECT other_text FROM feedback", String.class)).isNull();
    }

    @Test
    void wrongAnswersAreRefusedAndNothingIsStored() throws Exception {
        send(null, """
                {"question": "why-no-doodle", "choices": []}""")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.details.field").value("choices"));
        send(null, """
                {"question": "why-no-doodle", "choices": ["other"], "other": "%s"}""".formatted("가".repeat(501)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.details.reason").value("too_long"));
        send(null, """
                {"question": "elsewhere", "choices": ["no-need"]}""")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.details.field").value("question"));
        mvc.perform(withCsrf(post("/api/feedback"))).andExpect(status().isBadRequest());
        // Without the CSRF token, even signed out.
        mvc.perform(post("/api/feedback").contentType(MediaType.APPLICATION_JSON).content("""
                {"question": "why-no-doodle", "choices": ["no-need"]}"""))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.error.code").value("CSRF_INVALID"));

        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM feedback", Integer.class)).isZero();
    }

    @Test
    void signedOutSendersShareOneLimitPerSecond() throws Exception {
        String body = """
                {"question": "why-no-doodle", "choices": ["no-need"]}""";
        send(null, body).andExpect(status().isCreated());
        send(null, body).andExpect(status().isCreated());
        send(null, body).andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.error.code").value("RATE_LIMITED"));
        // A signed-in user has a limit of their own.
        send(newUser(), body).andExpect(status().isCreated());

        clock.advance(Duration.ofSeconds(1));
        send(null, body).andExpect(status().isCreated());
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM feedback", Integer.class)).isEqualTo(4);
    }

    @Test
    void onlyAnAdminReadsTheAnswersNewestFirstWithCounts() throws Exception {
        send(null, """
                {"question": "why-no-doodle", "choices": ["no-need", "too-many-eyes"]}""").andExpect(status().isCreated());
        clock.advance(Duration.ofSeconds(1));
        send(newUser(), """
                {"question": "why-no-doodle", "choices": ["too-many-eyes", "other"], "other": "부끄러워요"}""")
                .andExpect(status().isCreated());

        User admin = newUser();
        jdbc.update("UPDATE users SET role = 'ADMIN' WHERE id = ?", admin.getId());
        mvc.perform(get("/api/admin/feedback").with(authentication(session(admin))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(2))
                .andExpect(jsonPath("$.items[0].other").value("부끄러워요"))
                .andExpect(jsonPath("$.items[0].choices[0]").value("too-many-eyes"))
                .andExpect(jsonPath("$.items[0].choices[1]").value("other"))
                .andExpect(jsonPath("$.items[0].signedIn").value(true))
                .andExpect(jsonPath("$.items[1].other").doesNotExist())
                .andExpect(jsonPath("$.items[1].signedIn").value(false))
                .andExpect(jsonPath("$.counts.why-no-doodle.too-many-eyes").value(2))
                .andExpect(jsonPath("$.counts.why-no-doodle.no-need").value(1))
                .andExpect(jsonPath("$.counts.why-no-doodle.other").value(1));
        mvc.perform(get("/api/admin/feedback").param("size", "101").with(authentication(session(admin))))
                .andExpect(status().isBadRequest());

        mvc.perform(get("/api/admin/feedback")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/admin/feedback").with(authentication(session(newUser()))))
                .andExpect(status().isForbidden());
    }

    private ResultActions send(User user, String body) throws Exception {
        MockHttpServletRequestBuilder request = withCsrf(post("/api/feedback"))
                .contentType(MediaType.APPLICATION_JSON).content(body);
        if (user != null) {
            request = request.with(authentication(session(user)));
        }
        return mvc.perform(request);
    }

    private User newUser() {
        User user = accounts.loginOrRegister("sub-" + UUID.randomUUID(), "f-" + UUID.randomUUID() + "@khu.ac.kr", true);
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
}
