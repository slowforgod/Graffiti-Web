package kr.ac.khu.graffiti.feedback;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import kr.ac.khu.graffiti.common.error.ApiException;
import kr.ac.khu.graffiti.common.error.ErrorCode;

/**
 * The survey questions and their choices (17-feedback, D-66). The ids are stored; the Korean wording lives in
 * the client ({@code frontend/src/feedback/feedbackApi.ts}). A new question or choice is a new entry here and
 * there, with no migration. Ids are never reused for a different meaning.
 */
public final class FeedbackCatalog {

    /** A choice that takes the sender's own words. */
    public static final String OTHER = "other";

    /** Question id → its choice ids, in display order. */
    static final Map<String, List<String>> QUESTIONS = Map.of(
            "why-no-doodle", List.of("no-need", "too-many-eyes", OTHER));

    /** A checked answer: the question, its choices in catalog order and the trimmed words of {@link #OTHER}. */
    public record Answer(String question, List<String> choices, String other) {
    }

    private FeedbackCatalog() {
    }

    /**
     * Checks one answer against the catalog (SEC-02): a known question, at least one known choice, no repeats,
     * words only with {@link #OTHER} and then not blank and at most {@code otherMaxLength} characters.
     */
    public static Answer check(String question, List<String> choices, String other, int otherMaxLength) {
        List<String> allowed = question == null ? null : QUESTIONS.get(question);
        if (allowed == null) {
            throw invalid("question", "unknown");
        }
        if (choices == null || choices.isEmpty()) {
            throw invalid("choices", "required");
        }
        Set<String> picked = new LinkedHashSet<>();
        for (String choice : choices) {
            if (choice == null || !allowed.contains(choice)) {
                throw invalid("choices", "unknown");
            }
            if (!picked.add(choice)) {
                throw invalid("choices", "repeated");
            }
        }
        String words = other == null ? null : other.strip();
        if (picked.contains(OTHER)) {
            if (words == null || words.isEmpty()) {
                throw invalid("other", "required");
            }
            if (words.codePointCount(0, words.length()) > otherMaxLength) {
                throw invalid("other", "too_long");
            }
        } else if (words != null && !words.isEmpty()) {
            throw invalid("other", "not_allowed");
        } else {
            words = null;
        }
        List<String> ordered = allowed.stream().filter(picked::contains).toList();
        return new Answer(question, ordered, words);
    }

    private static ApiException invalid(String field, String reason) {
        return new ApiException(ErrorCode.VALIDATION_FAILED, Map.of("field", field, "reason", reason));
    }
}
