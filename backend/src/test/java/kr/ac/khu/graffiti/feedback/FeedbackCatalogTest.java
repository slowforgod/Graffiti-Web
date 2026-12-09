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
        FeedbackCatalog.Answer answer = FeedbackCatalog.check(Q, List.of("no-need", "too-many-eyes", "no-topic"), null, 500);

        assertThat(answer.choices()).containsExactly("no-topic", "too-many-eyes", "no-need");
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
    void aSubmissionAnswersEachQuestionOnceInCatalogOrder() {
        List<FeedbackCatalog.Answer> answers = FeedbackCatalog.checkAll(List.of(
                new FeedbackCatalog.Raw("what-would-help", List.of("other", "balance-game"), "같이 그리기 이벤트"),
                new FeedbackCatalog.Raw(Q, List.of("embarrassed"), null)), 500);

        assertThat(answers).extracting(FeedbackCatalog.Answer::question).containsExactly(Q, "what-would-help");
        assertThat(answers.get(1).choices()).containsExactly("balance-game", "other");
        assertThat(answers.get(1).other()).isEqualTo("같이 그리기 이벤트");
    }

    @Test
    void theDisplayOrderNamesEveryQuestion() {
        assertThat(FeedbackCatalog.order()).containsExactlyInAnyOrderElementsOf(FeedbackCatalog.QUESTIONS.keySet());
    }

    @Test
    void aSubmissionNeedsAnAnswerAndEachQuestionOnlyOnce() {
        assertThatThrownBy(() -> FeedbackCatalog.checkAll(List.of(), 500))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.details())
                        .containsEntry("field", "answers").containsEntry("reason", "required"));
        assertThatThrownBy(() -> FeedbackCatalog.checkAll(null, 500)).isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> FeedbackCatalog.checkAll(List.of(new FeedbackCatalog.Raw(Q, List.of("no-need"), null),
                new FeedbackCatalog.Raw(Q, List.of("no-topic"), null)), 500))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.details())
                        .containsEntry("field", "question").containsEntry("reason", "repeated"));
        assertThatThrownBy(() -> FeedbackCatalog.checkAll(List.of(
                new FeedbackCatalog.Raw("what-would-help", List.of("no-need"), null)), 500))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.details())
                        .containsEntry("field", "choices").containsEntry("question", "what-would-help"));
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
