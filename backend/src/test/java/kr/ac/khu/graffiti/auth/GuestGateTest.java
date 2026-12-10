package kr.ac.khu.graffiti.auth;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import kr.ac.khu.graffiti.support.MutableClock;
import org.junit.jupiter.api.Test;

class GuestGateTest {

    private final MutableClock clock = new MutableClock(Instant.parse("2026-12-10T10:00:30Z"));
    private final GuestGate gate = new GuestGate(2, clock);

    @Test
    void everyoneSharesTheMinutesPlaces() {
        assertThat(gate.tryAcquire()).isTrue();
        assertThat(gate.tryAcquire()).isTrue();
        assertThat(gate.tryAcquire()).isFalse();

        clock.advance(Duration.ofSeconds(29));
        assertThat(gate.tryAcquire()).isFalse();
        clock.advance(Duration.ofSeconds(1));
        assertThat(gate.tryAcquire()).isTrue();
    }

    @Test
    void thePauseIsASwitch() {
        assertThat(gate.isPaused()).isFalse();
        gate.setPaused(true);
        assertThat(gate.isPaused()).isTrue();
        gate.setPaused(false);
        assertThat(gate.isPaused()).isFalse();
    }
}
