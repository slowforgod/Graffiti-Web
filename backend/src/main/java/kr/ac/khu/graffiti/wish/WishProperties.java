package kr.ac.khu.graffiti.wish;

import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.time.Duration;
import java.time.OffsetDateTime;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.validation.annotation.Validated;

/**
 * Every number of the wish tree (W-14: the wish exception to INV-10), under {@code graffiti.wish}. The graffiti
 * board's {@code GraffitiProperties} does not know about it. Invalid values fail application startup.
 */
@Validated
@ConfigurationProperties("graffiti.wish")
public record WishProperties(
        @NotNull @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime opensAt,
        @NotNull @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime closesAt,
        boolean rootRedirect,
        @Positive int maxLength,
        @Positive int maxCodePoints,
        @Positive @Max(9) int maxPerGuest,
        @Positive int createsPerMinute,
        @NotNull Duration pollInterval,
        @NotNull Duration boardMaxAge,
        @Positive @Max(100) int adminPageSize,
        @NotNull @Valid Tree tree,
        @NotNull @Valid Keywords keywords) {

    public record Tree(@Positive int baseHeightCm, @Positive int stepCm, @Positive int cardsPerStep) {
    }

    public record Keywords(@Positive int maxKeywords, @Positive int keywordMaxLength, @Positive int maxFileBytes) {
    }

    @AssertTrue(message = "graffiti.wish.opens-at must be before closes-at")
    public boolean isOpenBeforeClose() {
        return opensAt == null || closesAt == null || opensAt.isBefore(closesAt);
    }

    @AssertTrue(message = "graffiti.wish poll-interval and board-max-age must be positive")
    public boolean isDurationsPositive() {
        return pollInterval != null && boardMaxAge != null && !pollInterval.isNegative() && !pollInterval.isZero()
                && !boardMaxAge.isNegative() && !boardMaxAge.isZero();
    }

    WishSeason season() {
        return new WishSeason(opensAt.toInstant(), closesAt.toInstant());
    }

    TreeHeight treeHeight() {
        return new TreeHeight(tree.baseHeightCm(), tree.stepCm(), tree.cardsPerStep());
    }
}
