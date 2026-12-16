package kr.ac.khu.graffiti.wish;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import kr.ac.khu.graffiti.user.User;
import org.junit.jupiter.api.Test;

/** W-13, 19 AC-47: "이 기기 기록 모두 지우기" takes the guest's wishes with it, hidden ones and their records too. */
class WishWithdrawalIT extends WishWebTest {

    @Test
    void wipingThisDeviceDeletesEveryWishOfTheGuest() throws Exception {
        User leaving = guest();
        User staying = guest();
        created(leaving, "걸린 것");
        String hidden = created(leaving, "숨긴 것");
        hide(hidden);
        created(staying, "남는 것");

        mvc.perform(as(leaving, withCsrf(delete("/api/me")))).andExpect(status().isNoContent());

        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM wish WHERE user_id = ?", Integer.class,
                leaving.getId())).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM wish_action", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE id = ?", Integer.class,
                leaving.getId())).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM wish", Integer.class)).isEqualTo(1);

        // W-09: the cached tree catches up once it is older than board-max-age.
        clock.advance(Duration.ofSeconds(6));
        mvc.perform(get("/api/wishes")).andExpect(jsonPath("$.count").value(1))
                .andExpect(jsonPath("$.wishes[0].text").value("남는 것"));
    }
}
