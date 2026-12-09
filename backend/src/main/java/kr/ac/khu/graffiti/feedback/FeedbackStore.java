package kr.ac.khu.graffiti.feedback;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.namedparam.SqlParameterSource;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

/** The {@code feedback}, {@code feedback_answer} and {@code feedback_choice} tables (DB.md §2, V10). Parameters only (SEC-01). */
@Repository
class FeedbackStore {

    record Row(long id, boolean signedIn, Instant createdAt, List<FeedbackCatalog.Answer> answers) {
    }

    private static final String INSERT = """
            INSERT INTO feedback (signed_in, created_at) VALUES (:signedIn, :createdAt)""";

    private static final String INSERT_ANSWER = """
            INSERT INTO feedback_answer (feedback_id, question, other_text) VALUES (:id, :question, :other)""";

    private static final String INSERT_CHOICE = """
            INSERT INTO feedback_choice (feedback_id, question, choice) VALUES (:id, :question, :choice)""";

    private static final String LIST = """
            SELECT id, signed_in, created_at FROM feedback ORDER BY id DESC LIMIT :limit OFFSET :offset""";

    private static final String ANSWERS = """
            SELECT feedback_id, question, other_text FROM feedback_answer WHERE feedback_id IN (:ids)""";

    private static final String CHOICES = """
            SELECT feedback_id, question, choice FROM feedback_choice WHERE feedback_id IN (:ids)""";

    private static final String COUNTS = """
            SELECT question, choice, COUNT(*) AS n FROM feedback_choice GROUP BY question, choice""";

    private final NamedParameterJdbcTemplate jdbc;

    FeedbackStore(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional
    long save(List<FeedbackCatalog.Answer> answers, boolean signedIn, Instant at) {
        MapSqlParameterSource params = new MapSqlParameterSource("signedIn", signedIn)
                .addValue("createdAt", LocalDateTime.ofInstant(at, ZoneOffset.UTC));
        KeyHolder key = new GeneratedKeyHolder();
        jdbc.update(INSERT, params, key, new String[] {"id"});
        long id = key.getKey().longValue();
        jdbc.batchUpdate(INSERT_ANSWER, answers.stream()
                .map(a -> new MapSqlParameterSource("id", id).addValue("question", a.question())
                        .addValue("other", a.other()))
                .toArray(SqlParameterSource[]::new));
        jdbc.batchUpdate(INSERT_CHOICE, answers.stream()
                .flatMap(a -> a.choices().stream().map(c -> new MapSqlParameterSource("id", id)
                        .addValue("question", a.question()).addValue("choice", c)))
                .toArray(SqlParameterSource[]::new));
        return id;
    }

    /** Newest first. Answers and choices come back in catalog order. */
    List<Row> list(int page, int size) {
        MapSqlParameterSource window = new MapSqlParameterSource("limit", size).addValue("offset", (long) page * size);
        record Head(long id, boolean signedIn, Instant createdAt) {
        }
        List<Head> heads = jdbc.query(LIST, window, (rs, n) -> new Head(rs.getLong("id"), rs.getBoolean("signed_in"),
                rs.getObject("created_at", LocalDateTime.class).toInstant(ZoneOffset.UTC)));
        if (heads.isEmpty()) {
            return List.of();
        }
        MapSqlParameterSource ids = new MapSqlParameterSource("ids", heads.stream().map(Head::id).toList());
        Map<Long, Map<String, String>> others = new LinkedHashMap<>();
        jdbc.query(ANSWERS, ids, rs -> {
            others.computeIfAbsent(rs.getLong("feedback_id"), k -> new LinkedHashMap<>())
                    .put(rs.getString("question"), rs.getString("other_text"));
        });
        Map<Long, Map<String, List<String>>> choices = new LinkedHashMap<>();
        jdbc.query(CHOICES, ids, rs -> {
            choices.computeIfAbsent(rs.getLong("feedback_id"), k -> new LinkedHashMap<>())
                    .computeIfAbsent(rs.getString("question"), k -> new ArrayList<>()).add(rs.getString("choice"));
        });
        return heads.stream().map(h -> {
            Map<String, String> words = others.getOrDefault(h.id(), Map.of());
            Map<String, List<String>> picked = choices.getOrDefault(h.id(), Map.of());
            List<FeedbackCatalog.Answer> answers = FeedbackCatalog.order().stream()
                    .filter(words::containsKey)
                    .map(q -> new FeedbackCatalog.Answer(q, inCatalogOrder(q, picked.getOrDefault(q, List.of())),
                            words.get(q)))
                    .toList();
            return new Row(h.id(), h.signedIn(), h.createdAt(), answers);
        }).toList();
    }

    long count() {
        Long n = jdbc.getJdbcTemplate().queryForObject("SELECT COUNT(*) FROM feedback", Long.class);
        return n == null ? 0 : n;
    }

    /** Question id → choice id → how many submissions ticked it. */
    Map<String, Map<String, Long>> counts() {
        Map<String, Map<String, Long>> counts = new LinkedHashMap<>();
        jdbc.query(COUNTS, rs -> {
            counts.computeIfAbsent(rs.getString("question"), q -> new LinkedHashMap<>())
                    .put(rs.getString("choice"), rs.getLong("n"));
        });
        return counts;
    }

    private static List<String> inCatalogOrder(String question, List<String> choices) {
        List<String> order = FeedbackCatalog.QUESTIONS.getOrDefault(question, List.of());
        return choices.stream().sorted(Comparator.comparingInt(c -> {
            int i = order.indexOf(c);
            return i < 0 ? Integer.MAX_VALUE : i;
        })).toList();
    }
}
