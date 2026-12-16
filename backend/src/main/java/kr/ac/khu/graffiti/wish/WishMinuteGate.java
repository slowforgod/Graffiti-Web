package kr.ac.khu.graffiti.wish;

import java.time.Clock;

/**
 * W-06: at most {@code perMinute} new wishes per wall-clock minute for everyone together. One server (D-01),
 * so a counter in memory is enough; a restart starts from zero.
 */
public class WishMinuteGate {

    private static final long MINUTE_MILLIS = 60_000;

    private final int perMinute;
    private final Clock clock;
    private long minute = Long.MIN_VALUE;
    private int count;

    WishMinuteGate(int perMinute, Clock clock) {
        this.perMinute = perMinute;
        this.clock = clock;
    }

    /** Takes one place in this minute, or returns false when the minute is full. */
    public synchronized boolean tryAcquire() {
        long now = Math.floorDiv(clock.millis(), MINUTE_MILLIS);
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

    /** Whole seconds until the next minute starts, at least 1. */
    public long secondsLeftInMinute() {
        long left = MINUTE_MILLIS - Math.floorMod(clock.millis(), MINUTE_MILLIS);
        return Math.max(1, (left + 999) / 1000);
    }
}
