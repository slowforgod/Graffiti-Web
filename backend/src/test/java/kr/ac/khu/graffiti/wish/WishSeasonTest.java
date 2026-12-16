package kr.ac.khu.graffiti.wish;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.OffsetDateTime;
import org.junit.jupiter.api.Test;

/** W-12, 19 AC-27/AC-28: the edges of opening and closing in Korean time, to the millisecond. */
class WishSeasonTest {

    private static final Instant OPENS = OffsetDateTime.parse("2026-12-17T06:00:00+09:00").toInstant();
    private static final Instant CLOSES = OffsetDateTime.parse("2027-01-01T00:00:00+09:00").toInstant();
    private final WishSeason season = new WishSeason(OPENS, CLOSES);

    @Test
    void isNotOpenUntilTheOpeningInstant() {
        assertThat(season.phase(Instant.parse("2026-12-16T20:59:59.999Z"))).isEqualTo(WishSeason.Phase.BEFORE);
        assertThat(season.phase(Instant.parse("2026-12-16T21:00:00.000Z"))).isEqualTo(WishSeason.Phase.OPEN);
    }

    @Test
    void closesAtMidnightOnNewYearKoreanTime() {
        assertThat(season.phase(Instant.parse("2026-12-31T14:59:59.999Z"))).isEqualTo(WishSeason.Phase.OPEN);
        assertThat(season.phase(Instant.parse("2026-12-31T15:00:00.000Z"))).isEqualTo(WishSeason.Phase.CLOSED);
    }
}
