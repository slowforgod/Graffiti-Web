package kr.ac.khu.graffiti.wish;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

/**
 * W-04: the server counts and checks a wish exactly as the browser does. Both read the same case file,
 * {@code frontend/src/christmas/wish-length-cases.json} (19 AC-7..AC-11).
 */
class WishTextTest {

    private static final Path CASES = Path.of("..", "frontend", "src", "christmas", "wish-length-cases.json");

    static Stream<Arguments> cases() throws IOException {
        JsonNode doc = new ObjectMapper().readTree(Files.readString(CASES));
        int maxLength = doc.get("maxLength").asInt();
        int maxCodePoints = doc.get("maxCodePoints").asInt();
        List<Arguments> out = new ArrayList<>();
        for (JsonNode c : doc.get("cases")) {
            String reason = c.get("reason").isNull() ? null : c.get("reason").asText();
            out.add(Arguments.of(c.get("name").asText(), c.get("input").asText(), c.get("length").asInt(), reason,
                    maxLength, maxCodePoints));
        }
        return out.stream();
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("cases")
    void countsAndChecksLikeTheBrowser(String name, String input, int length, String reason, int maxLength,
            int maxCodePoints) {
        WishText.Result result = WishText.check(input, maxLength, maxCodePoints);

        assertThat(result.length()).as("length").isEqualTo(length);
        assertThat(result.problem() == null ? null : result.problem().name()).as("problem").isEqualTo(reason);
        if (reason == null) {
            assertThat(result.text()).isEqualTo(input.strip());
        }
    }
}
