package kr.ac.khu.graffiti.wish;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Timestamp;
import kr.ac.khu.graffiti.user.User;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

/** SEC rules on the wish API (19 AC-32, AC-34, AC-36; SEC-03, SEC-07, SEC-15). */
class WishSecurityIT extends WishWebTest {

    // AC-32, SEC-07: /api/admin/wishes/** is for admins only.
    @Test
    void theAdminApiRefusesEveryoneElse() throws Exception {
        String id = created(guest(), "소원");
        User user = guest();
        String[] gets = {"/api/admin/wishes", "/api/admin/wishes/" + id + "/actions", "/api/admin/wishes/export"};
        for (String path : gets) {
            mvc.perform(get(path)).andExpect(status().isUnauthorized());
            mvc.perform(as(user, get(path))).andExpect(status().isForbidden());
        }
        String[] posts = {"/api/admin/wishes/" + id + "/hide", "/api/admin/wishes/" + id + "/restore",
            "/api/admin/wishes/keywords", "/api/admin/wishes/keywords/preview"};
        for (String path : posts) {
            mvc.perform(withCsrf(post(path)).contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isUnauthorized());
            mvc.perform(as(user, withCsrf(post(path))).contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isForbidden());
        }
        mvc.perform(get("/api/wishes")).andExpect(jsonPath("$.count").value(1));
    }

    // AC-34, SEC-03.
    @Test
    void changesNeedTheCsrfToken() throws Exception {
        User user = guest();
        String id = created(user, "소원");
        mvc.perform(as(user, post("/api/wishes")).contentType(MediaType.APPLICATION_JSON).content("{\"text\":\"a\"}"))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.error.code").value("CSRF_INVALID"));
        mvc.perform(as(user, put("/api/wishes/" + id)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"text\":\"a\"}")).andExpect(status().isForbidden());
        mvc.perform(as(user, delete("/api/wishes/" + id))).andExpect(status().isForbidden());
        User admin = admin();
        mvc.perform(as(admin, post("/api/admin/wishes/" + id + "/hide"))).andExpect(status().isForbidden());
        mvc.perform(get("/api/wishes")).andExpect(jsonPath("$.wishes[0].text").value("소원"));
    }

    @Test
    void writingNeedsASession() throws Exception {
        create(null, "익명").andExpect(status().isUnauthorized());
    }

    // AC-36, W-03, SEC-15: a guest banned on the graffiti board writes no wish either.
    @Test
    void aBannedGuestWritesNoWish() throws Exception {
        User user = guest();
        String id = created(user, "차단 전");
        jdbc.update("UPDATE users SET banned_at = ? WHERE id = ?", Timestamp.from(clock.instant()), user.getId());
        create(user, "차단 후").andExpect(status().isForbidden()).andExpect(jsonPath("$.error.code").value("BANNED"));
        edit(user, id, "차단 후 고침").andExpect(jsonPath("$.error.code").value("BANNED"));
    }
}
