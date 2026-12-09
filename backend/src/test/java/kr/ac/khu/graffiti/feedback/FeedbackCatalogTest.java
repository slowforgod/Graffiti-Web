package kr.ac.khu.graffiti.feedback;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Arrays;
import java.util.List;
import kr.ac.khu.graffiti.common.error.ApiException;
import org.junit.jupiter.api.Test;

class FeedbackCatalogTest {

    private static final String Q = "why-no-doodle";

    @Test
    void severalChoicesComeBackInCatalogOrderWithoutWords() {
        FeedbackCatalog.Answer answer = FeedbackCatalog.check(Q, List.of("too-many-eyes", "no-need"), null, 500);

        assertThat(answer.choices()).containsExactly("no-need", "too-many-eyes");
        assertThat(answer.other()).isNull();
    }

    @Test
    void otherKeepsTheTrimmedWords() {
        FeedbackCatalog.Answer answer = FeedbackCatalog.check(Q, List.of("other"), "  그릴 게 없어요 \n", 500);

        assertThat(answer.choices()).containsExactly("other");
        assertThat(answer.other()).isEqualTo("그릴 게 없어요");
    }

    @Test
    void blankWordsWithoutOtherAreDropped() {
        assertThat(FeedbackCatalog.check(Q, List.of("no-need"), "   ", 500).other()).isNull();
    }

    @Test
    void theLimitCountsCharactersNotUtf16Units() {
        String emoji = "😀".repeat(5);
        assertThat(FeedbackCatalog.check(Q, List.of("other"), emoji, 5).other()).isEqualTo(emoji);
        rejects(Q, List.of("other"), emoji + "a", 5, "other", "too_long");
    }

    @Test
    void wrongAnswersAreRefusedWithTheField() {
        rejects("nope", List.of("no-need"), null, 500, "question", "unknown");
        rejects(null, List.of("no-need"), null, 500, "question", "unknown");
        rejects(Q, List.of(), null, 500, "choices", "required");
        rejects(Q, null, null, 500, "choices", "required");
        rejects(Q, List.of("maybe"), null, 500, "choices", "unknown");
        rejects(Q, Arrays.asList("no-need", null), null, 500, "choices", "unknown");
        rejects(Q, List.of("no-need", "no-need"), null, 500, "choices", "repeated");
        rejects(Q, List.of("other"), null, 500, "other", "required");
        rejects(Q, List.of("other"), "  ", 500, "other", "required");
        rejects(Q, List.of("no-need"), "words", 500, "other", "not_allowed");
    }

    private static void rejects(String q, List<String> choices, String other, int max, String field,
            String reason) {
        assertThatThrownBy(() -> FeedbackCatalog.check(q, choices, other, max))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.details())
                        .containsEntry("field", field).containsEntry("reason", reason));
    }
}
