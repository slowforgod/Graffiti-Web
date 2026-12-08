package kr.ac.khu.graffiti.doodle;

import java.util.regex.Pattern;

/**
 * The colour {@code c} of a stroke or a text (D-58): either a palette index (D-07, the form every doodle had
 * before) or a free colour written {@code #RRGGBB}, or {@code #RRGGBBAA} when it is see-through. Upper-case hex
 * only and no {@code FF} alpha, so one colour has one spelling and the payload is stored as sent. Pure.
 */
public final class DoodleColor {

    private static final Pattern HEX = Pattern.compile("#[0-9A-F]{6}([0-9A-F]{2})?");

    private DoodleColor() {
    }

    /**
     * Throws {@link IllegalArgumentException} whose message is the reason when {@code c} is not a colour:
     * {@code not_in_palette} (missing, or a number outside the palette), {@code not_a_color} (any other type,
     * or a string that is not canonical hex) or {@code too_transparent} (alpha below {@code minAlpha}).
     */
    public static void check(Object c, int paletteSize, int minAlpha) {
        if (c instanceof String s) {
            if (!HEX.matcher(s).matches()) {
                throw new IllegalArgumentException("not_a_color");
            }
            if (s.length() == 9) {
                int alpha = Integer.parseInt(s.substring(7), 16);
                if (alpha == 0xFF) {
                    throw new IllegalArgumentException("not_a_color");
                }
                if (alpha < minAlpha) {
                    throw new IllegalArgumentException("too_transparent");
                }
            }
            return;
        }
        if (c == null || c instanceof Integer) {
            Integer i = (Integer) c;
            if (i == null || i < 0 || i >= paletteSize) {
                throw new IllegalArgumentException("not_in_palette");
            }
            return;
        }
        if (c instanceof Number) {
            throw new IllegalArgumentException("not_in_palette");
        }
        throw new IllegalArgumentException("not_a_color");
    }

    /** {@code 0xRRGGBB} of a free colour that passed {@link #check}; its alpha is left out. */
    public static int rgb(String hex) {
        if (!HEX.matcher(hex).matches()) {
            throw new IllegalArgumentException("not_a_color");
        }
        return Integer.parseInt(hex.substring(1, 7), 16);
    }
}
