package kr.ac.khu.graffiti.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.servlet.http.Cookie;
import java.util.List;
import java.util.UUID;
import kr.ac.khu.graffiti.auth.GuestGate;
import kr.ac.khu.graffiti.auth.SessionUser;
import kr.ac.khu.graffiti.support.WebIntegrationTest;
import kr.ac.khu.graffiti.user.User;
import kr.ac.khu.graffiti.user.UserAccountService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** "새 게스트 일시 중지" (18-anonymous §5.4): admins only, every change logged (SEC-14). */
class GuestPauseIT extends WebIntegrationTest {

    private static final String CSRF = "test-csrf-token";

    @Autowired
    private MockMvc mvc;

    @Autowired
    private UserAccountService accounts;

    @Autowired
    private GuestGate gate;

    @Autowired
    private JdbcTemplate jdbc;

    @AfterEach
    void unpause() {
        gate.setPaused(false);
    }

    @Test
    void anAdminPausesAndResumesAndEachChangeIsLoggedOnce() throws Exception {
        User admin = user();
        jdbc.update("UPDATE users SET role = 'ADMIN' WHERE id = ?", admin.getId());
        int before = actions(admin);

        mvc.perform(pause(true).with(authentication(session(admin))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.paused").value(true));
        mvc.perform(pause(true).with(authentication(session(admin)))).andExpect(status().isOk());
        assertThat(gate.isPaused()).isTrue();
        mvc.perform(get("/api/admin/guests/pause").with(authentication(session(admin))))
                .andExpect(jsonPath("$.paused").value(true));
        mvc.perform(pause(false).with(authentication(session(admin))))
                .andExpect(jsonPath("$.paused").value(false));

        assertThat(gate.isPaused()).isFalse();
        assertThat(jdbc.queryForList("SELECT action FROM moderation_action WHERE actor_id = ? ORDER BY id",
                String.class, admin.getId())).endsWith("PAUSE_GUESTS", "RESUME_GUESTS");
        assertThat(actions(admin)).isEqualTo(before + 2);
    }

    @Test
    void othersCannotTouchIt() throws Exception {
        mvc.perform(pause(true)).andExpect(status().isUnauthorized());
        mvc.perform(pause(true).with(authentication(session(user())))).andExpect(status().isForbidden());
        assertThat(gate.isPaused()).isFalse();
    }

    private int actions(User admin) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM moderation_action WHERE actor_id = ?", Integer.class,
                admin.getId());
    }

    private static MockHttpServletRequestBuilder pause(boolean paused) {
        return put("/api/admin/guests/pause").contentType(MediaType.APPLICATION_JSON)
                .content("{\"paused\":" + paused + "}")
                .cookie(new Cookie("XSRF-TOKEN", CSRF)).header("X-XSRF-TOKEN", CSRF);
    }

    private User user() {
        User user = accounts.loginOrRegister("sub-" + UUID.randomUUID(), "p-" + UUID.randomUUID() + "@khu.ac.kr", true);
        accounts.consent(user.getId());
        return user;
    }

    private static UsernamePasswordAuthenticationToken session(User user) {
        return UsernamePasswordAuthenticationToken.authenticated(new SessionUser(user.getId()), null,
                List.of(new SimpleGrantedAuthority("ROLE_USER")));
    }
}
