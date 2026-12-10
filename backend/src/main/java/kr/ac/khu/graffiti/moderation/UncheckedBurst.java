package kr.ac.khu.graffiti.moderation;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import kr.ac.khu.graffiti.config.GraffitiProperties;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Caps D-42 (18-anonymous §5.4): at most {@code max} doodles may be let through UNCHECKED within {@code window}
 * for everyone together. Counted in memory outside the page queue (INV-02); a restart starts from zero.
 */
@Component
public class UncheckedBurst {

    private final Duration window;
    private final int max;
    private final Clock clock;
    private final Deque<Instant> admitted = new ArrayDeque<>();

    @Autowired
    UncheckedBurst(GraffitiProperties props, Clock clock) {
        this(props.moderation().uncheckedBurst().window(), props.moderation().uncheckedBurst().max(), clock);
    }

    UncheckedBurst(Duration window, int max, Clock clock) {
        this.window = window;
        this.max = max;
        this.clock = clock;
    }

    /** No cap: for tests that build a service by hand. */
    static UncheckedBurst unlimited(Clock clock) {
        return new UncheckedBurst(Duration.ofSeconds(1), Integer.MAX_VALUE, clock);
    }

    /** Takes a place for one more UNCHECKED doodle, or returns false when the window is full. */
    public synchronized boolean tryAdmit() {
        Instant now = clock.instant();
        Instant oldest = now.minus(window);
        while (!admitted.isEmpty() && !admitted.peekFirst().isAfter(oldest)) {
            admitted.pollFirst();
        }
        if (admitted.size() >= max) {
            return false;
        }
        admitted.addLast(now);
        return true;
    }
}
