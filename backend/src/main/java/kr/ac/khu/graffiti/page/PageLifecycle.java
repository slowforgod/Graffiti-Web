package kr.ac.khu.graffiti.page;

import java.time.Instant;

/** Page state rules (D-15, D-69, INV-03): one direction only, and the countdown is never cancelled. */
public final class PageLifecycle {

    private PageLifecycle() {
    }

    /**
     * {@code countdownStarted + countdownDuration}, or {@code null} before the countdown: a page has no
     * time limit of its own and turns only after its countdown (D-69).
     */
    public static Instant scheduledEnd(Instant countdownStartedAt, PageRules rules) {
        return countdownStartedAt == null ? null : countdownStartedAt.plus(rules.countdownDuration());
    }

    public static boolean shouldStartCountdown(PageStatus status, int occupancyPermille, PageRules rules) {
        return status == PageStatus.ACTIVE && occupancyPermille >= rules.countdownThresholdPermille();
    }

    public static boolean canTransition(PageStatus from, PageStatus to) {
        return switch (from) {
            case ACTIVE -> to == PageStatus.COUNTDOWN || to == PageStatus.ENDED;
            case COUNTDOWN -> to == PageStatus.ENDED;
            case ENDED -> false;
        };
    }
}
