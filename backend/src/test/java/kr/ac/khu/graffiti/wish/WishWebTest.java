package kr.ac.khu.graffiti.wish;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import kr.ac.khu.graffiti.auth.SessionUser;
import kr.ac.khu.graffiti.support.MutableClock;
import kr.ac.khu.graffiti.support.WebIntegrationTest;
import kr.ac.khu.graffiti.user.User;
import kr.ac.khu.graffiti.user.UserAccountService;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * Shared set-up for the wish integration tests: empty wish tables, a clock inside the season at a minute no
 * other test used (the per-minute cap of W-06 counts wall-clock minutes), guests and admins.
 */
abstract class WishWebTest extends WebIntegrationTest {

    static final String CSRF_TOKEN = "test-csrf-token";
    static final Instant OPENS = Instant.parse("2026-12-16T21:00:00Z");
    static final Instant CLOSES = Instant.parse("2026-12-31T15:00:00Z");
    private static final AtomicInteger MINUTES = new AtomicInteger();

    @Autowired
    MockMvc mvc;

    @Autowired
    MutableClock clock;

    @Autowired
    UserAccountService accounts;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    ObjectMapper json;

    @BeforeEach
    void emptyWishTablesAndAFreshMinute() {
        jdbc.update("DELETE FROM wish_keyword_report");
        jdbc.update("DELETE FROM wish_action");
        jdbc.update("DELETE FROM wish");
        freshMinute();
    }

    /** Moves the clock to the start of a minute inside the season that no earlier test has used. */
    void freshMinute() {
        clock.set(Instant.parse("2026-12-20T00:00:00Z").plus(Duration.ofMinutes(MINUTES.incrementAndGet())));
    }

    User guest() {
        return accounts.createGuest();
    }

    User admin() {
        User user = accounts.loginOrRegister("sub-" + UUID.randomUUID(), "a-" + UUID.randomUUID() + "@gmail.com", true);
        accounts.consent(user.getId());
        jdbc.update("UPDATE users SET role = 'ADMIN' WHERE id = ?", user.getId());
        return user;
    }

    static UsernamePasswordAuthenticationToken session(User user) {
        return UsernamePasswordAuthenticationToken.authenticated(new SessionUser(user.getId()), null,
                List.of(new SimpleGrantedAuthority("ROLE_USER")));
    }

    static MockHttpServletRequestBuilder withCsrf(MockHttpServletRequestBuilder request) {
        return request.cookie(new Cookie("XSRF-TOKEN", CSRF_TOKEN)).header("X-XSRF-TOKEN", CSRF_TOKEN);
    }

    MockHttpServletRequestBuilder as(User user, MockHttpServletRequestBuilder request) {
        return user == null ? request : request.with(authentication(session(user)));
    }

    ResultActions create(User user, String text) throws Exception {
        return mvc.perform(as(user, withCsrf(post("/api/wishes")))
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("text", text))));
    }

    ResultActions edit(User user, String id, String text) throws Exception {
        return mvc.perform(as(user, withCsrf(put("/api/wishes/" + id)))
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of("text", text))));
    }

    ResultActions remove(User user, String id) throws Exception {
        return mvc.perform(as(user, withCsrf(delete("/api/wishes/" + id))));
    }

    String created(User user, String text) throws Exception {
        String body = create(user, text).andReturn().getResponse().getContentAsString();
        JsonNode node = json.readTree(body);
        if (!node.has("id")) {
            throw new AssertionError("not created: " + body);
        }
        return node.get("id").asText();
    }

    /** Hangs {@code n} wishes, three per new guest, each guest in a fresh minute so the cap never bites. */
    void hang(int n) throws Exception {
        User user = null;
        for (int i = 0; i < n; i++) {
            if (i % 3 == 0) {
                user = guest();
            }
            if (i % 15 == 0) {
                freshMinute();
            }
            created(user, "소원 " + i);
        }
    }

    /** Hides through the admin API, as an admin would (W-11). */
    void hide(String id) throws Exception {
        if (hider == null) {
            hider = admin();
        }
        mvc.perform(as(hider, withCsrf(post("/api/admin/wishes/" + id + "/hide"))))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk());
    }

    private User hider;
}
