package kr.ac.khu.graffiti.wish;

import java.text.BreakIterator;
import java.util.regex.Pattern;

/**
 * W-04: a wish is typed text. Outer Unicode White_Space is dropped, then what the reader sees as one letter
 * (an extended grapheme cluster, so 👨‍👩‍👧 or 🇰🇷 is one) is counted. The browser counts the same way with
 * {@code Intl.Segmenter}; both are tested against {@code frontend/src/christmas/wish-length-cases.json}.
 */
public final class WishText {

    public enum Problem { BLANK, TOO_LONG, CONTROL_CHAR, TOO_MANY_CODE_POINTS }

    /** {@code text}: the stripped text; {@code problem}: null when the wish may be hung. */
    public record Result(String text, int length, Problem problem) {

        public boolean ok() {
            return problem == null;
        }
    }

    private static final Pattern OUTER_SPACE = Pattern.compile("^\\p{IsWhite_Space}+|\\p{IsWhite_Space}+$");

    private WishText() {
    }

    public static Result check(String raw, int maxLength, int maxCodePoints) {
        String text = raw == null ? "" : OUTER_SPACE.matcher(raw).replaceAll("");
        int length = graphemes(text);
        if (text.isEmpty()) {
            return new Result(text, length, Problem.BLANK);
        }
        if (text.codePointCount(0, text.length()) > maxCodePoints) {
            return new Result(text, length, Problem.TOO_MANY_CODE_POINTS);
        }
        if (text.codePoints().anyMatch(c -> Character.getType(c) == Character.CONTROL)) {
            return new Result(text, length, Problem.CONTROL_CHAR);
        }
        if (length > maxLength) {
            return new Result(text, length, Problem.TOO_LONG);
        }
        return new Result(text, length, null);
    }

    static int graphemes(String text) {
        BreakIterator it = BreakIterator.getCharacterInstance();
        it.setText(text);
        int count = 0;
        while (it.next() != BreakIterator.DONE) {
            count++;
        }
        return count;
    }
}
