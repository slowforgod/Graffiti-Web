package kr.ac.khu.graffiti.wish;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import kr.ac.khu.graffiti.support.MutableClock;
import org.junit.jupiter.api.Test;

/** W-06, 19 AC-25: at most N new wishes per wall-clock minute for everyone together. */
class WishMinuteGateTest {

    private final MutableClock clock = new MutableClock(Instant.parse("2026-12-20T03:00:10Z"));
    private final WishMinuteGate gate = new WishMinuteGate(20, clock);

    @Test
    void lets20ThroughThenRefusesTheRestOfTheMinute() {
        for (int i = 0; i < 20; i++) {
            assertThat(gate.tryAcquire()).as("wish %d", i + 1).isTrue();
        }
        assertThat(gate.tryAcquire()).isFalse();
        assertThat(gate.secondsLeftInMinute()).isEqualTo(50);
    }

    @Test
    void opensAgainWhenTheNextMinuteStarts() {
        for (int i = 0; i < 20; i++) {
            gate.tryAcquire();
        }
        clock.set(Instant.parse("2026-12-20T03:00:59.999Z"));
        assertThat(gate.tryAcquire()).isFalse();
        clock.advance(Duration.ofMillis(1));
        assertThat(gate.tryAcquire()).isTrue();
    }
}
