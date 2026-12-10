package kr.ac.khu.graffiti.auth;

import java.time.Clock;
import java.util.concurrent.atomic.AtomicBoolean;
import kr.ac.khu.graffiti.config.GraffitiProperties;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Who may become a guest right now (18-anonymous §5.4): at most {@code creations-per-minute} new guests per
 * wall-clock minute for everyone together, and none while an admin has paused new guests. The pause lives in
 * memory, so a restart lifts it.
 */
@Component
public class GuestGate {

    private final int perMinute;
    private final Clock clock;
    private final AtomicBoolean paused = new AtomicBoolean();
    private long minute = Long.MIN_VALUE;
    private int count;

    @Autowired
    GuestGate(GraffitiProperties props, Clock clock) {
        this(props.guest().creationsPerMinute(), clock);
    }

    GuestGate(int perMinute, Clock clock) {
        this.perMinute = perMinute;
        this.clock = clock;
    }

    public boolean isPaused() {
        return paused.get();
    }

    public void setPaused(boolean value) {
        paused.set(value);
    }

    /** Takes one place in this minute, or returns false when the minute is full. */
    public synchronized boolean tryAcquire() {
        long now = Math.floorDiv(clock.millis(), 60_000);
        if (now != minute) {
            minute = now;
            count = 0;
        }
        if (count >= perMinute) {
            return false;
        }
        count++;
        return true;
    }
}
