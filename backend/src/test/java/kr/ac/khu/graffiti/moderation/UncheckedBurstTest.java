package kr.ac.khu.graffiti.moderation;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import kr.ac.khu.graffiti.support.MutableClock;
import org.junit.jupiter.api.Test;

class UncheckedBurstTest {

    private final MutableClock clock = new MutableClock(Instant.parse("2026-12-10T10:00:00Z"));
    private final UncheckedBurst burst = new UncheckedBurst(Duration.ofMinutes(10), 2, clock);

    @Test
    void aPlaceFreesWhenItsDoodleLeavesTheWindow() {
        assertThat(burst.tryAdmit()).isTrue();
        clock.advance(Duration.ofMinutes(4));
        assertThat(burst.tryAdmit()).isTrue();
        assertThat(burst.tryAdmit()).isFalse();

        clock.advance(Duration.ofMinutes(6));   // the first is now exactly 10 minutes old
        assertThat(burst.tryAdmit()).isTrue();
        assertThat(burst.tryAdmit()).isFalse();
    }

    @Test
    void aRefusalTakesNoPlace() {
        burst.tryAdmit();
        burst.tryAdmit();
        for (int i = 0; i < 5; i++) {
            assertThat(burst.tryAdmit()).isFalse();
        }
        clock.advance(Duration.ofMinutes(10));
        assertThat(burst.tryAdmit()).isTrue();
        assertThat(burst.tryAdmit()).isTrue();
    }
}
