package kr.ac.khu.graffiti.wish;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import kr.ac.khu.graffiti.common.error.ApiException;
import kr.ac.khu.graffiti.common.error.ErrorCode;

/**
 * W-10: checks an uploaded keyword result (docs/christmas/API.md §5.2). It comes from a file a person hands in,
 * so every field is checked and anything else is refused, naming where it went wrong.
 */
public class KeywordReportParser {

    static final String FORMAT = "wish-keywords/1";
    private static final Set<String> TOP_FIELDS = Set.of("format", "asOf", "total", "keywords");
    private static final Set<String> KEYWORD_FIELDS = Set.of("keyword", "count");
    private static final ObjectMapper JSON = JsonMapper.builder()
            .enable(JsonParser.Feature.STRICT_DUPLICATE_DETECTION).build();

    public record Keyword(String keyword, int count) {
    }

    public record Report(Instant asOf, int total, List<Keyword> keywords) {
    }

    private final int maxKeywords;
    private final int keywordMaxLength;

    KeywordReportParser(int maxKeywords, int keywordMaxLength) {
        this.maxKeywords = maxKeywords;
        this.keywordMaxLength = keywordMaxLength;
    }

    public Report parse(String json, Instant now, Instant opensAt) {
        JsonNode root;
        try {
            root = JSON.readTree(json);
        } catch (Exception e) {
            throw invalid("body", "not_json");
        }
        if (root == null || !root.isObject()) {
            throw invalid("body", "not_object");
        }
        unknownField(root, TOP_FIELDS, "");
        if (!root.path("format").isTextual() || !FORMAT.equals(root.get("format").asText())) {
            throw invalid("format", "not_allowed");
        }
        Instant asOf = asOf(root.path("asOf"), now, opensAt);
        int total = positiveInt(root.path("total"), "total");
        JsonNode list = root.path("keywords");
        if (!list.isArray() || list.isEmpty() || list.size() > maxKeywords) {
            throw invalid("keywords", "size");
        }
        List<Keyword> keywords = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < list.size(); i++) {
            String at = "keywords[" + i + "]";
            JsonNode item = list.get(i);
            if (!item.isObject()) {
                throw invalid(at, "not_object");
            }
            unknownField(item, KEYWORD_FIELDS, at + ".");
            if (!item.path("keyword").isTextual()) {
                throw invalid(at + ".keyword", "not_text");
            }
            WishText.Result word = WishText.check(item.get("keyword").asText(), keywordMaxLength, keywordMaxLength * 10);
            if (!word.ok() || !seen.add(word.text())) {
                throw invalid(at + ".keyword", word.ok() ? "duplicate" : word.problem().name());
            }
            int count = positiveInt(item.path("count"), at + ".count");
            if (count > total) {
                throw invalid(at + ".count", "above_total");
            }
            keywords.add(new Keyword(word.text(), count));
        }
        keywords.sort(Comparator.comparingInt(Keyword::count).reversed());
        return new Report(asOf, total, List.copyOf(keywords));
    }

    private static Instant asOf(JsonNode node, Instant now, Instant opensAt) {
        if (!node.isTextual()) {
            throw invalid("asOf", "not_text");
        }
        Instant asOf;
        try {
            asOf = OffsetDateTime.parse(node.asText()).toInstant();
        } catch (DateTimeParseException e) {
            throw invalid("asOf", "not_iso_with_offset");
        }
        if (asOf.isAfter(now) || asOf.isBefore(opensAt)) {
            throw invalid("asOf", "out_of_season");
        }
        return asOf;
    }

    private static int positiveInt(JsonNode node, String field) {
        if (!node.isInt() || node.asInt() < 1) {
            throw invalid(field, "not_positive_integer");
        }
        return node.asInt();
    }

    private static void unknownField(JsonNode node, Set<String> allowed, String prefix) {
        for (Iterator<String> names = node.fieldNames(); names.hasNext(); ) {
            String name = names.next();
            if (!allowed.contains(name)) {
                throw invalid(prefix + name, "unknown_field");
            }
        }
    }

    private static ApiException invalid(String field, String reason) {
        return new ApiException(ErrorCode.WISH_KEYWORDS_INVALID, Map.of("field", field, "reason", reason));
    }
}
