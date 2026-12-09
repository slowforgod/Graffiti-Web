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
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import kr.ac.khu.graffiti.auth.SessionUser;
import kr.ac.khu.graffiti.page.FreshPage;
import kr.ac.khu.graffiti.page.PageCommand;
import kr.ac.khu.graffiti.page.PageCommandProcessor;
import kr.ac.khu.graffiti.page.PageSnapshot;
import kr.ac.khu.graffiti.page.event.DoodleRemoved;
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
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Withdrawal against MySQL (D-63): the account and every row of it go, other people's rows stay. */
@Import(WithdrawalIT.Removed.class)
class WithdrawalIT extends WebIntegrationTest {

    private static final String CSRF_TOKEN = "test-csrf-token";
    private static final String ACROSS = """
            {"kind": "DRAWING", "payload": {"v": 1, "strokes": [{"c": 3, "w": 8, "p": [470, 10, 490, 12]}]}}""";
    private static final String FAR = """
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
    private PageCommandProcessor processor;

    @Autowired
    private Removed removed;

    private PageSnapshot page;
    private User author;
    private User other;

    @BeforeEach
    void startOnFreshPage() {
        page = FreshPage.start(context, clock);
        author = newUser();
        other = newUser();
        removed.clear();
    }

    @Test
    void withdrawingDeletesTheAccountAndAllItsRows() throws Exception {
        long old = publish(author, FAR);
        long held = publish(author, ACROSS);
        jdbc.update("UPDATE doodle SET status = 'HELD' WHERE id = ?", held);
        page = FreshPage.start(context, clock);
        long theirs = publish(other, FAR);
        int othersCells = occupiedCells();
        long mine = publish(author, ACROSS);
        mvc.perform(withCsrf(put("/api/doodles/{id}/like", theirs)).with(authentication(session(author))))
                .andExpect(status().is2xxSuccessful());
        mvc.perform(withCsrf(put("/api/doodles/{id}/like", mine)).with(authentication(session(other))))
                .andExpect(status().is2xxSuccessful());
        jdbc.update("""
                INSERT INTO ml_prediction (doodle_id, mode, outcome, ocr_text, created_at)
                VALUES (?, 'SHADOW', 'OK', 'hello', ?)""", mine, now());
        jdbc.update("""
                INSERT INTO moderation_action (actor_type, action, target_doodle_id, target_user_id, created_at)
                VALUES ('AI', 'HOLD', ?, ?, ?)""", held, author.getId(), now());
        // As an admin the author once took someone else's doodle down.
        jdbc.update("""
                INSERT INTO moderation_action (actor_type, actor_id, action, target_doodle_id, target_user_id, created_at)
                VALUES ('ADMIN', ?, 'REJECT', ?, ?, ?)""", author.getId(), theirs, other.getId(), now());
        jdbc.update("UPDATE doodle SET removed_by = ? WHERE id = ?", author.getId(), theirs);
        removed.clear();

        mvc.perform(withCsrf(delete("/api/me")).with(authentication(session(author))))
                .andExpect(status().isNoContent());

        assertThat(count("SELECT COUNT(*) FROM users WHERE id = ?", author.getId())).isZero();
        assertThat(count("SELECT COUNT(*) FROM doodle WHERE author_id = ?", author.getId())).isZero();
        assertThat(count("SELECT COUNT(*) FROM doodle_chunk WHERE doodle_id IN (?, ?, ?)", old, mine, held)).isZero();
        assertThat(count("SELECT COUNT(*) FROM doodle_like WHERE user_id = ? OR doodle_id = ?", author.getId(), mine))
                .isZero();
        assertThat(count("SELECT COUNT(*) FROM ml_prediction WHERE doodle_id = ?", mine)).isZero();
        assertThat(count("SELECT COUNT(*) FROM moderation_action WHERE target_user_id = ? OR actor_id = ?",
                author.getId(), author.getId())).isZero();
        // Other people's rows stay; the admin action about them loses only its actor.
        assertThat(count("SELECT COUNT(*) FROM doodle WHERE id = ? AND removed_by IS NULL", theirs)).isEqualTo(1);
        assertThat(count("SELECT COUNT(*) FROM moderation_action WHERE target_doodle_id = ? AND actor_id IS NULL",
                theirs)).isEqualTo(1);
        assertThat(count("SELECT COUNT(*) FROM users WHERE id = ?", other.getId())).isEqualTo(1);
        // Only the published doodle of the current page leaves the canvas.
        assertThat(removed.doodles).singleElement().satisfies(e -> {
            assertThat(e.doodleId()).isEqualTo(mine);
            assertThat(e.chunks()).containsExactly(0, 1);
        });
        assertThat(occupiedCells()).isEqualTo(othersCells);
        mvc.perform(get("/api/pages/{p}/doodles", page.id()).param("chunks", "0,1"))
                .andExpect(jsonPath("$.doodles").isEmpty());
        // The old session no longer finds an account.
        mvc.perform(get("/api/me").with(authentication(session(author))))
                .andExpect(jsonPath("$.authenticated").value(false));
    }

    @Test
    void aBannedOrUnconsentedUserMayWithdrawToo() throws Exception {
        jdbc.update("UPDATE users SET banned_at = ? WHERE id = ?", now(), author.getId());
        User fresh = accounts.loginOrRegister("sub-" + UUID.randomUUID(), "w-" + UUID.randomUUID() + "@gmail.com", true);

        mvc.perform(withCsrf(delete("/api/me")).with(authentication(session(author))))
                .andExpect(status().isNoContent());
        mvc.perform(withCsrf(delete("/api/me")).with(authentication(session(fresh))))
                .andExpect(status().isNoContent());

        assertThat(count("SELECT COUNT(*) FROM users WHERE id IN (?, ?)", author.getId(), fresh.getId())).isZero();
    }

    @Test
    void withdrawingNeedsALoginAndTheCsrfToken() throws Exception {
        mvc.perform(withCsrf(delete("/api/me"))).andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/me").with(authentication(session(author))))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.error.code").value("CSRF_INVALID"));

        assertThat(count("SELECT COUNT(*) FROM users WHERE id = ?", author.getId())).isEqualTo(1);
    }

    @Test
    void theSameGoogleAccountStartsOverAsANewUser() throws Exception {
        String sub = "sub-" + UUID.randomUUID();
        String email = "again-" + UUID.randomUUID() + "@gmail.com";
        User first = accounts.loginOrRegister(sub, email, true);

        mvc.perform(withCsrf(delete("/api/me")).with(authentication(session(first))))
                .andExpect(status().isNoContent());
        User again = accounts.loginOrRegister(sub, email, true);

        assertThat(again.getId()).isNotEqualTo(first.getId());
        assertThat(again.hasConsented()).isFalse();
    }

    // D-65: a ban outlives the withdrawal as a hash of the Google subject, and nothing else.
    @Test
    void aBannedGoogleAccountComesBackBanned() throws Exception {
        String sub = "sub-" + UUID.randomUUID();
        User banned = accounts.loginOrRegister(sub, "b-" + UUID.randomUUID() + "@gmail.com", true);
        jdbc.update("UPDATE users SET banned_at = ?, ban_reason = '도배' WHERE id = ?", now(), banned.getId());

        mvc.perform(withCsrf(delete("/api/me")).with(authentication(session(banned))))
                .andExpect(status().isNoContent());
        mvc.perform(withCsrf(delete("/api/me")).with(authentication(session(author))))
                .andExpect(status().isNoContent());

        assertThat(jdbc.queryForList("SELECT * FROM banned_account WHERE sub_hash = SHA2(?, 256)", sub))
                .singleElement().satisfies(row -> assertThat(row).containsOnlyKeys("sub_hash", "banned_at",
                        "ban_reason").containsEntry("ban_reason", "도배"));
        assertThat(count("SELECT COUNT(*) FROM banned_account WHERE sub_hash = SHA2(?, 256)", author.getGoogleSub()))
                .isZero();
        User again = accounts.loginOrRegister(sub, "b2-" + UUID.randomUUID() + "@gmail.com", true);
        assertThat(again.isBanned()).isTrue();
        assertThat(count("SELECT COUNT(*) FROM users WHERE id = ? AND banned_at IS NOT NULL", again.getId()))
                .isEqualTo(1);
    }

    // --- helpers ---

    private long publish(User user, String body) throws Exception {
        jdbc.update("UPDATE users SET last_posted_at = NULL WHERE id = ?", user.getId());
        mvc.perform(withCsrf(post("/api/pages/{p}/doodles", page.id())).with(authentication(session(user)))
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isCreated());
        return jdbc.queryForObject("SELECT MAX(id) FROM doodle WHERE author_id = ?", Long.class, user.getId());
    }

    private int occupiedCells() {
        byte[] bitmap = processor.submit(new PageCommand.GetMinimap(page.id())).join().bitmap();
        int n = 0;
        for (byte b : bitmap) {
            n += Integer.bitCount(b & 0xFF);
        }
        return n;
    }

    private int count(String sql, Object... args) {
        return jdbc.queryForObject(sql, Integer.class, args);
    }

    private static LocalDateTime now() {
        return LocalDateTime.now(ZoneOffset.UTC);
    }

    private User newUser() {
        User user = accounts.loginOrRegister("sub-" + UUID.randomUUID(), "w-" + UUID.randomUUID() + "@gmail.com", true);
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
    static class Removed {

        final List<DoodleRemoved> doodles = new CopyOnWriteArrayList<>();

        @EventListener
        void on(DoodleRemoved event) {
            doodles.add(event);
        }

        void clear() {
            doodles.clear();
        }
    }
}
