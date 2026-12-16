package kr.ac.khu.graffiti.wish;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import kr.ac.khu.graffiti.common.error.ApiException;
import kr.ac.khu.graffiti.common.error.ErrorCode;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** W-10, christmas API.md §5.2, 19 AC-39/AC-40: the uploaded keyword result is checked strictly. */
class KeywordReportParserTest {

    private static final Instant OPENS = Instant.parse("2026-12-16T21:00:00Z");
    private static final Instant NOW = Instant.parse("2026-12-20T00:00:00Z");
    private final KeywordReportParser parser = new KeywordReportParser(30, 20);

    @Test
    void acceptsTheDocumentedExampleAndSortsByCount() {
        KeywordReportParser.Report report = parser.parse("""
                {"format": "wish-keywords/1", "asOf": "2026-12-19T15:00:00Z", "total": 3,
                 "keywords": [{"keyword": " 건강 ", "count": 1}, {"keyword": "취업", "count": 2},
                              {"keyword": "여행", "count": 1}]}""", NOW, OPENS);

        assertThat(report.asOf()).isEqualTo(Instant.parse("2026-12-19T15:00:00Z"));
        assertThat(report.total()).isEqualTo(3);
        assertThat(report.keywords()).extracting(KeywordReportParser.Keyword::keyword)
                .containsExactly("취업", "건강", "여행");
    }

    @Test
    void readsAnOffsetTimeAsTheSameInstant() {
        KeywordReportParser.Report report = parser.parse("""
                {"format": "wish-keywords/1", "asOf": "2026-12-20T00:00:00+09:00", "total": 1,
                 "keywords": [{"keyword": "취업", "count": 1}]}""", NOW, OPENS);
        assertThat(report.asOf()).isEqualTo(Instant.parse("2026-12-19T15:00:00Z"));
    }

    @ParameterizedTest(name = "{0}")
    @CsvSource(delimiter = '|', value = {
        "not json | x | body",
        "an array | [] | body",
        "unknown field | {\"format\":\"wish-keywords/1\",\"asOf\":\"2026-12-19T15:00:00Z\",\"total\":1,\"keywords\":[{\"keyword\":\"a\",\"count\":1}],\"x\":1} | x",
        "missing format | {\"asOf\":\"2026-12-19T15:00:00Z\",\"total\":1,\"keywords\":[{\"keyword\":\"a\",\"count\":1}]} | format",
        "wrong format | {\"format\":\"wish-keywords/2\",\"asOf\":\"2026-12-19T15:00:00Z\",\"total\":1,\"keywords\":[{\"keyword\":\"a\",\"count\":1}]} | format",
        "asOf without zone | {\"format\":\"wish-keywords/1\",\"asOf\":\"2026-12-19T15:00:00\",\"total\":1,\"keywords\":[{\"keyword\":\"a\",\"count\":1}]} | asOf",
        "asOf in the future | {\"format\":\"wish-keywords/1\",\"asOf\":\"2026-12-20T00:00:01Z\",\"total\":1,\"keywords\":[{\"keyword\":\"a\",\"count\":1}]} | asOf",
        "asOf before opening | {\"format\":\"wish-keywords/1\",\"asOf\":\"2026-12-16T20:59:59Z\",\"total\":1,\"keywords\":[{\"keyword\":\"a\",\"count\":1}]} | asOf",
        "total zero | {\"format\":\"wish-keywords/1\",\"asOf\":\"2026-12-19T15:00:00Z\",\"total\":0,\"keywords\":[{\"keyword\":\"a\",\"count\":1}]} | total",
        "total as text | {\"format\":\"wish-keywords/1\",\"asOf\":\"2026-12-19T15:00:00Z\",\"total\":\"3\",\"keywords\":[{\"keyword\":\"a\",\"count\":1}]} | total",
        "no keywords | {\"format\":\"wish-keywords/1\",\"asOf\":\"2026-12-19T15:00:00Z\",\"total\":1,\"keywords\":[]} | keywords",
        "blank keyword | {\"format\":\"wish-keywords/1\",\"asOf\":\"2026-12-19T15:00:00Z\",\"total\":1,\"keywords\":[{\"keyword\":\"  \",\"count\":1}]} | keywords[0].keyword",
        "keyword too long | {\"format\":\"wish-keywords/1\",\"asOf\":\"2026-12-19T15:00:00Z\",\"total\":1,\"keywords\":[{\"keyword\":\"가나다라마바사아자차카타파하가나다라마바사\",\"count\":1}]} | keywords[0].keyword",
        "duplicate keyword | {\"format\":\"wish-keywords/1\",\"asOf\":\"2026-12-19T15:00:00Z\",\"total\":2,\"keywords\":[{\"keyword\":\"취업\",\"count\":1},{\"keyword\":\" 취업\",\"count\":1}]} | keywords[1].keyword",
        "count above total | {\"format\":\"wish-keywords/1\",\"asOf\":\"2026-12-19T15:00:00Z\",\"total\":2,\"keywords\":[{\"keyword\":\"취업\",\"count\":3}]} | keywords[0].count",
        "count zero | {\"format\":\"wish-keywords/1\",\"asOf\":\"2026-12-19T15:00:00Z\",\"total\":2,\"keywords\":[{\"keyword\":\"취업\",\"count\":0}]} | keywords[0].count",
        "count fraction | {\"format\":\"wish-keywords/1\",\"asOf\":\"2026-12-19T15:00:00Z\",\"total\":2,\"keywords\":[{\"keyword\":\"취업\",\"count\":1.5}]} | keywords[0].count",
        "extra field in a keyword | {\"format\":\"wish-keywords/1\",\"asOf\":\"2026-12-19T15:00:00Z\",\"total\":2,\"keywords\":[{\"keyword\":\"취업\",\"count\":1,\"ids\":[1]}]} | keywords[0].ids",
    })
    void refusesAndPointsAtTheWrongField(String name, String body, String field) {
        assertThatThrownBy(() -> parser.parse(body, NOW, OPENS))
                .isInstanceOfSatisfying(ApiException.class, e -> {
                    assertThat(e.code()).isEqualTo(ErrorCode.WISH_KEYWORDS_INVALID);
                    assertThat(e.details()).containsEntry("field", field);
                });
    }

    @Test
    void refusesMoreThan30Keywords() {
        String keywords = IntStream.rangeClosed(1, 31)
                .mapToObj(i -> "{\"keyword\":\"k" + i + "\",\"count\":1}").collect(Collectors.joining(","));
        assertThatThrownBy(() -> parser.parse("{\"format\":\"wish-keywords/1\",\"asOf\":\"2026-12-19T15:00:00Z\","
                + "\"total\":1,\"keywords\":[" + keywords + "]}", NOW, OPENS))
                .isInstanceOfSatisfying(ApiException.class,
                        e -> assertThat(e.details()).containsEntry("field", "keywords"));
    }
}
