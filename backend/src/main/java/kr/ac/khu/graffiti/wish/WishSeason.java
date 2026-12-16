package kr.ac.khu.graffiti.wish;

import java.time.Instant;

/** W-12: before {@code opensAt} nothing may be written; from {@code closesAt} only reading and deleting. */
public record WishSeason(Instant opensAt, Instant closesAt) {

    public enum Phase { BEFORE, OPEN, CLOSED }

    public Phase phase(Instant now) {
        if (now.isBefore(opensAt)) {
            return Phase.BEFORE;
        }
        return now.isBefore(closesAt) ? Phase.OPEN : Phase.CLOSED;
    }
}
