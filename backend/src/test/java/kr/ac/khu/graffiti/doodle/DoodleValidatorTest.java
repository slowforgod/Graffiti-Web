package kr.ac.khu.graffiti.doodle;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Arrays;
import java.util.List;
import kr.ac.khu.graffiti.doodle.DoodleValidator.Box;
import kr.ac.khu.graffiti.doodle.DoodleValidator.DrawingPayload;
import kr.ac.khu.graffiti.doodle.DoodleValidator.InvalidDoodleException;
import kr.ac.khu.graffiti.doodle.DoodleValidator.Limits;
import kr.ac.khu.graffiti.doodle.DoodleValidator.Size;
import kr.ac.khu.graffiti.doodle.DoodleValidator.StrokeInput;
import kr.ac.khu.graffiti.doodle.DoodleValidator.TextPayload;
import kr.ac.khu.graffiti.doodle.DoodleValidator.Validated;
import kr.ac.khu.graffiti.page.CellGeometry;
import kr.ac.khu.graffiti.page.Footprint;
import org.junit.jupiter.api.Test;

class DoodleValidatorTest {

    private static final CellGeometry GEOMETRY = new CellGeometry(7680, 4320, 48);
    private static final Limits LIMITS = new Limits(GEOMETRY, 480, 12, 2, 16,
            10, 512, 512, 512, List.of("pretendard", "jalnan"), 125, 26);

    @Test
    void drawingBboxIsThePointsWidenedByHalfTheWidth() {
        Validated v = drawing(stroke(3, 8, 470, 10, 490, 12));

        assertThat(v.kind()).isEqualTo("DRAWING");
        assertThat(v.bbox()).isEqualTo(new Box(466, 6, 28, 10));
        // Crosses the border of chunks 0 and 1.
        assertThat(v.chunks()).containsExactly(0, 1);
        assertThat(v.footprint()).isEqualTo(Footprint.ofStrokes(
                List.of(new Footprint.Stroke(8, new int[] {470, 10, 490, 12})), GEOMETRY));
        assertThat(v.payload()).isInstanceOf(DrawingPayload.class);
    }

    @Test
    void storedBboxIsClippedToTheCanvas() {
        Validated corner = drawing(stroke(0, 16, 2, 3));
        assertThat(corner.bbox()).isEqualTo(new Box(0, 0, 10, 11));
        assertThat(corner.chunks()).containsExactly(0);

        Validated far = drawing(stroke(0, 16, 7679, 4319));
        assertThat(far.bbox()).isEqualTo(new Box(7671, 4311, 9, 9));
        assertThat(far.chunks()).containsExactly(8 * 16 + 15);
    }

    @Test
    void theBboxLimitCountsTheStrokeWidthAsTheClientDoes() {
        // A drawing has its own, smaller limit (D-48): 496 + 16 = 512 fits, one pixel more does not.
        assertThat(drawing(stroke(0, 16, 100, 100, 596, 100)).bbox().w()).isEqualTo(512);
        assertRefused(() -> drawing(stroke(0, 16, 100, 100, 597, 100)), "strokes", "too_big");
        // The limit holds across strokes too.
        assertRefused(() -> drawing(stroke(0, 2, 100, 100), stroke(0, 2, 700, 100)), "strokes", "too_big");
    }

    @Test
    void anyWholeWidthFromTheMinimumToTheMaximumIsAllowed() {
        for (int w : new int[] {2, 3, 7, 13, 16}) {
            assertThat(((DrawingPayload) drawing(stroke(0, w, 100, 100)).payload()).strokes().get(0).w()).isEqualTo(w);
        }
    }

    @Test
    void drawingsAreRefusedField() {
        assertRefused(() -> DoodleValidator.drawing(new DrawingPayload(1, List.of()), null, LIMITS), "strokes",
                "required");
        assertRefused(() -> DoodleValidator.drawing(new DrawingPayload(1, null), null, LIMITS), "strokes",
                "required");
        assertRefused(() -> DoodleValidator.drawing(new DrawingPayload(2, List.of(stroke(0, 2, 1, 1))), null, LIMITS),
                "v", "unsupported");
        assertRefused(() -> drawing(stroke(12, 2, 1, 1)), "c", "not_in_palette");
        assertRefused(() -> drawing(stroke(-1, 2, 1, 1)), "c", "not_in_palette");
        assertRefused(() -> drawing(new StrokeInput(null, 2, new int[] {1, 1})), "c", "not_in_palette");
        assertRefused(() -> drawing(stroke(0, 1, 1, 1)), "w", "not_allowed");
        assertRefused(() -> drawing(stroke(0, 17, 1, 1)), "w", "not_allowed");
        assertRefused(() -> drawing(new StrokeInput(0, 2, new int[] {1, 2, 3})), "p", "pairs");
        assertRefused(() -> drawing(new StrokeInput(0, 2, new int[0])), "p", "pairs");
        assertRefused(() -> drawing(stroke(0, 2, 7680, 1)), "p", "out_of_canvas");
        assertRefused(() -> drawing(stroke(0, 2, 1, -1)), "p", "out_of_canvas");
        assertRefused(() -> DoodleValidator.drawing(new DrawingPayload(1, List.of(stroke(0, 2, 1, 1))),
                new Size(10, 10), LIMITS), "bbox", "not_allowed");
    }

    @Test
    void textKeepsTheClientBoxWithinTheD31Bounds() {
        Validated v = text("안녕\n경희대", 24, 1500, 900, 72, 48);

        assertThat(v.kind()).isEqualTo("TEXT");
        assertThat(v.bbox()).isEqualTo(new Box(1500, 900, 72, 48));
        assertThat(v.footprint()).isEqualTo(Footprint.ofBox(1500, 900, 72, 48, GEOMETRY));
        assertThat(v.chunks()).containsExactly(16 + 3); // (1500, 900) is chunk col 3, row 1
        assertThat(v.payload()).isEqualTo(new TextPayload(1, "안녕\n경희대", 0, 24, 1500, 900, null, null));
    }

    @Test
    void textBoxUpperBounds() {
        // Longest line is 3 characters at size 24: up to 72 x 1.25 = 90 wide; 2 lines: up to 67.2 high.
        assertThat(text("안녕\n경희대", 24, 0, 0, 90, 67).bbox().h()).isEqualTo(67);
        assertRefused(() -> text("안녕\n경희대", 24, 0, 0, 91, 48), "bbox", "too_big");
        // A bound that is not whole is rounded up: 1 character at size 10 may be 12.5, so 13 wide.
        assertThat(text("가", 10, 0, 0, 13, 14).bbox().w()).isEqualTo(13);
        assertRefused(() -> text("가", 10, 0, 0, 14, 14), "bbox", "too_big");
        assertRefused(() -> text("안녕\n경희대", 24, 0, 0, 72, 68), "bbox", "too_big");
        assertRefused(() -> text("가", 24, 7670, 0, 20, 24), "bbox", "out_of_range");
        assertRefused(() -> text("가", 24, 0, 0, 0, 24), "bbox", "out_of_range");
        assertRefused(() -> textWith(new TextPayload(1, "가", 0, 24, 0, 0, null, null), null), "bbox", "required");
        // Many line breaks cannot draw outside the bbox limit: 6 lines of 96px.
        assertRefused(() -> text("가" + "\n".repeat(5), 96, 0, 0, 96, 512), "bbox", "too_big");
        assertRefused(() -> text("가", 24, 0, 0, 30, 513), "bbox", "out_of_range");
    }

    @Test
    void anyNumberOfLettersPassesWhileTheBoxFits() {
        // D-59: no letter limit. 500 letters in 10 lines of 50 at size 10 fit a 500 x 100 box.
        String lines = String.join("\n", java.util.Collections.nCopies(10, "가".repeat(50)));
        assertThat(text(lines, 10, 0, 0, 500, 100).kind()).isEqualTo("TEXT");
        assertThat(text("😀".repeat(200), 10, 0, 0, 512, 14).kind()).isEqualTo("TEXT");
        // The box still bounds it: 52 lines of 10px are taller than 512.
        String tall = String.join("\n", java.util.Collections.nCopies(52, "가"));
        assertRefused(() -> text(tall, 10, 0, 0, 13, 512), "bbox", "too_big");
    }

    @Test
    void anAlignmentIsKeptAsSentAndOnlyCentreOrRightAreNamed() {
        // D-60: left is the default and is not sent.
        Validated centred = textWith(new TextPayload(1, "가\n나다", 0, 24, 0, 0, null, "center"), new Size(60, 48));
        assertThat(((TextPayload) centred.payload()).a()).isEqualTo("center");
        assertThat(((TextPayload) textWith(new TextPayload(1, "가", 0, 24, 0, 0, null, "right"), new Size(30, 24))
                .payload()).a()).isEqualTo("right");
        assertThat(((TextPayload) textWith(new TextPayload(1, "가", 0, 24, 0, 0, null, null), new Size(30, 24))
                .payload()).a()).isNull();
        for (String bad : new String[] {"left", "CENTER", "justify", ""}) {
            assertRefused(() -> textWith(new TextPayload(1, "가", 0, 24, 0, 0, null, bad), new Size(30, 24)), "a",
                    "not_allowed");
        }
    }

    @Test
    void anyWholeSizeInTheRangeIsAllowed() {
        assertThat(text("가", 37, 0, 0, 40, 37).kind()).isEqualTo("TEXT");
        assertThat(text("가", 512, 0, 0, 1, 512).kind()).isEqualTo("TEXT");
        assertRefused(() -> textWith(new TextPayload(1, "a", 0, 9, 0, 0, null, null), new Size(1, 1)), "size", "not_allowed");
        assertRefused(() -> textWith(new TextPayload(1, "a", 0, 513, 0, 0, null, null), new Size(1, 1)), "size", "not_allowed");
    }

    @Test
    void aFreeColourIsKeptAsSentNextToPaletteIndices() {
        // D-58: old palette indices stay valid; "#RRGGBB" and "#RRGGBBAA" are free colours.
        Validated v = drawing(new StrokeInput("#12AB9F", 4, new int[] {10, 10}), new StrokeInput("#12AB9F80", 4,
                new int[] {20, 20}), new StrokeInput(3, 4, new int[] {30, 30}));

        assertThat(((DrawingPayload) v.payload()).strokes()).extracting(StrokeInput::c)
                .containsExactly("#12AB9F", "#12AB9F80", 3);
        assertThat(((TextPayload) textWith(new TextPayload(1, "가", "#00000040", 24, 0, 0, null, null), new Size(24, 24))
                .payload()).c()).isEqualTo("#00000040");
    }

    @Test
    void freeColoursAreRefusedOutsideTheirSpelling() {
        assertRefused(() -> drawing(colour("#12ab9f")), "c", "not_a_color");
        assertRefused(() -> drawing(colour("12AB9F")), "c", "not_a_color");
        assertRefused(() -> drawing(colour("#12AB9")), "c", "not_a_color");
        assertRefused(() -> drawing(colour("#12AB9F8")), "c", "not_a_color");
        assertRefused(() -> drawing(colour("red")), "c", "not_a_color");
        assertRefused(() -> drawing(colour("#12AB9FFF")), "c", "not_a_color");
        assertRefused(() -> drawing(colour(true)), "c", "not_a_color");
        assertRefused(() -> drawing(colour(List.of(1))), "c", "not_a_color");
        assertRefused(() -> drawing(colour(3.0)), "c", "not_in_palette");
        assertRefused(() -> drawing(colour(3L)), "c", "not_in_palette");
        // Below the least alpha (26): nearly invisible doodles would still fill the page.
        assertRefused(() -> drawing(colour("#00000019")), "c", "too_transparent");
        assertRefused(() -> drawing(colour("#00000000")), "c", "too_transparent");
        assertThat(drawing(colour("#0000001A")).kind()).isEqualTo("DRAWING");
        assertRefused(() -> textWith(new TextPayload(1, "a", "#ZZZZZZ", 24, 0, 0, null, null), new Size(1, 1)), "c",
                "not_a_color");
    }

    @Test
    void textsAreRefusedField() {
        assertRefused(() -> text("", 24, 0, 0, 1, 24), "text", "blank");
        assertRefused(() -> text(" \n ", 24, 0, 0, 24, 48), "text", "blank");
        assertRefused(() -> text("a\tb", 24, 0, 0, 72, 24), "text", "control_character");
        assertRefused(() -> text("a\rb", 24, 0, 0, 72, 24), "text", "control_character");
        assertRefused(() -> text("a\u0000", 24, 0, 0, 48, 24), "text", "control_character");
        assertRefused(() -> text("a\uD800", 24, 0, 0, 48, 24), "text", "control_character");
        assertRefused(() -> textWith(new TextPayload(1, null, 0, 24, 0, 0, null, null), new Size(1, 1)), "text", "required");
        assertRefused(() -> textWith(new TextPayload(1, "a", 12, 24, 0, 0, null, null), new Size(1, 1)), "c",
                "not_in_palette");
        assertRefused(() -> textWith(new TextPayload(1, "a", 0, 24, 7680, 0, null, null), new Size(1, 1)), "x",
                "out_of_canvas");
        assertRefused(() -> textWith(new TextPayload(1, "a", 0, 24, null, 0, null, null), new Size(1, 1)), "x",
                "out_of_canvas");
        assertRefused(() -> textWith(new TextPayload(null, "a", 0, 24, 0, 0, null, null), new Size(1, 1)), "v", "unsupported");
    }

    @Test
    void textKeepsAListedFontAndRefusesOthers() {
        Validated v = textWith(new TextPayload(1, "가", 0, 24, 0, 0, "jalnan", null), new Size(24, 24));

        assertThat(((TextPayload) v.payload()).f()).isEqualTo("jalnan");
        assertRefused(() -> textWith(new TextPayload(1, "가", 0, 24, 0, 0, "comic-sans", null), new Size(24, 24)), "f",
                "not_allowed");
        assertRefused(() -> textWith(new TextPayload(1, "가", 0, 24, 0, 0, "", null), new Size(24, 24)), "f",
                "not_allowed");
    }

    private static StrokeInput colour(Object c) {
        return new StrokeInput(c, 4, new int[] {10, 10});
    }

    private static StrokeInput stroke(int c, int w, int... points) {
        return new StrokeInput(c, w, points);
    }

    private static Validated drawing(StrokeInput... strokes) {
        return DoodleValidator.drawing(new DrawingPayload(1, Arrays.asList(strokes)), null, LIMITS);
    }

    private static Validated text(String text, int size, int x, int y, int w, int h) {
        return textWith(new TextPayload(1, text, 0, size, x, y, null, null), new Size(w, h));
    }

    private static Validated textWith(TextPayload payload, Size size) {
        return DoodleValidator.text(payload, size, LIMITS);
    }

    private static void assertRefused(Runnable call, String field, String reason) {
        assertThatThrownBy(call::run)
                .isInstanceOfSatisfying(InvalidDoodleException.class, e -> {
                    assertThat(e.field()).isEqualTo(field);
                    assertThat(e.reason()).isEqualTo(reason);
                });
    }
}
