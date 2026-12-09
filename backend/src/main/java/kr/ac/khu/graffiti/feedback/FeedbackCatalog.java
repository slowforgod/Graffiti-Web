package kr.ac.khu.graffiti.feedback;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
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
    static final Map<String, List<String>> QUESTIONS = questions();

    /** One raw answer as sent. */
    public record Raw(String question, List<String> choices, String other) {
    }

    /** A checked answer: the question, its choices in catalog order and the trimmed words of {@link #OTHER}. */
    public record Answer(String question, List<String> choices, String other) {
    }

    private FeedbackCatalog() {
    }

    private static Map<String, List<String>> questions() {
        Map<String, List<String>> q = new LinkedHashMap<>();
        q.put("why-no-doodle", List.of("no-topic", "embarrassed", "tools-hard", "too-many-eyes", "more-fun-watching",
                "no-need", OTHER));
        q.put("what-would-help", List.of("balance-game", "with-friends", OTHER));
        return Map.copyOf(q);
    }

    /**
     * Checks a submission (SEC-02): at least one answer, each to a known question asked once, in catalog order.
     * Questions left blank are simply not sent.
     */
    public static List<Answer> checkAll(List<Raw> answers, int otherMaxLength) {
        if (answers == null || answers.isEmpty()) {
            throw invalid("answers", "required", null);
        }
        Map<String, Answer> byQuestion = new HashMap<>();
        for (Raw raw : answers) {
            if (raw == null) {
                throw invalid("answers", "required", null);
            }
            Answer answer = check(raw.question(), raw.choices(), raw.other(), otherMaxLength);
            if (byQuestion.put(answer.question(), answer) != null) {
                throw invalid("question", "repeated", answer.question());
            }
        }
        List<Answer> ordered = new ArrayList<>();
        for (String question : order()) {
            if (byQuestion.containsKey(question)) {
                ordered.add(byQuestion.get(question));
            }
        }
        return ordered;
    }

    /**
     * Checks one answer against the catalog: a known question, at least one known choice, no repeats, words only
     * with {@link #OTHER} and then not blank and at most {@code otherMaxLength} characters.
     */
    public static Answer check(String question, List<String> choices, String other, int otherMaxLength) {
        List<String> allowed = question == null ? null : QUESTIONS.get(question);
        if (allowed == null) {
            throw invalid("question", "unknown", null);
        }
        if (choices == null || choices.isEmpty()) {
            throw invalid("choices", "required", question);
        }
        Set<String> picked = new LinkedHashSet<>();
        for (String choice : choices) {
            if (choice == null || !allowed.contains(choice)) {
                throw invalid("choices", "unknown", question);
            }
            if (!picked.add(choice)) {
                throw invalid("choices", "repeated", question);
            }
        }
        String words = other == null ? null : other.strip();
        if (picked.contains(OTHER)) {
            if (words == null || words.isEmpty()) {
                throw invalid("other", "required", question);
            }
            if (words.codePointCount(0, words.length()) > otherMaxLength) {
                throw invalid("other", "too_long", question);
            }
        } else if (words != null && !words.isEmpty()) {
            throw invalid("other", "not_allowed", question);
        } else {
            words = null;
        }
        List<String> ordered = allowed.stream().filter(picked::contains).toList();
        return new Answer(question, ordered, words);
    }

    /** Question ids in display order. */
    static List<String> order() {
        return List.of("why-no-doodle", "what-would-help");
    }

    private static ApiException invalid(String field, String reason, String question) {
        Map<String, Object> details = new HashMap<>();
        details.put("field", field);
        details.put("reason", reason);
        if (question != null) {
            details.put("question", question);
        }
        return new ApiException(ErrorCode.VALIDATION_FAILED, details);
    }
}
