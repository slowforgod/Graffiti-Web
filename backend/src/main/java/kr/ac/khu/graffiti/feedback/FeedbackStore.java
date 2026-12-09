package kr.ac.khu.graffiti.feedback;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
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

/** The {@code feedback} and {@code feedback_choice} tables (DB.md §2, V10). Parameters only (SEC-01). */
@Repository
class FeedbackStore {

    record Row(long id, String question, List<String> choices, String other, boolean signedIn, Instant createdAt) {
    }

    private static final String INSERT = """
            INSERT INTO feedback (question, other_text, signed_in, created_at)
            VALUES (:question, :other, :signedIn, :createdAt)""";

    private static final String INSERT_CHOICE = """
            INSERT INTO feedback_choice (feedback_id, choice) VALUES (:id, :choice)""";

    private static final String LIST = """
            SELECT id, question, other_text, signed_in, created_at FROM feedback
            ORDER BY id DESC LIMIT :limit OFFSET :offset""";

    private static final String CHOICES = """
            SELECT feedback_id, choice FROM feedback_choice WHERE feedback_id IN (:ids)""";

    private static final String COUNTS = """
            SELECT f.question, c.choice, COUNT(*) AS n
            FROM feedback_choice c JOIN feedback f ON f.id = c.feedback_id
            GROUP BY f.question, c.choice""";

    private final NamedParameterJdbcTemplate jdbc;

    FeedbackStore(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional
    long save(FeedbackCatalog.Answer answer, boolean signedIn, Instant at) {
        MapSqlParameterSource params = new MapSqlParameterSource("question", answer.question())
                .addValue("other", answer.other())
                .addValue("signedIn", signedIn)
                .addValue("createdAt", LocalDateTime.ofInstant(at, ZoneOffset.UTC));
        KeyHolder key = new GeneratedKeyHolder();
        jdbc.update(INSERT, params, key, new String[] {"id"});
        long id = key.getKey().longValue();
        SqlParameterSource[] choices = answer.choices().stream()
                .map(c -> new MapSqlParameterSource("id", id).addValue("choice", c))
                .toArray(SqlParameterSource[]::new);
        jdbc.batchUpdate(INSERT_CHOICE, choices);
        return id;
    }

    /** Newest first. Choices come back in catalog order. */
    List<Row> list(int page, int size) {
        MapSqlParameterSource window = new MapSqlParameterSource("limit", size).addValue("offset", (long) page * size);
        List<Row> rows = jdbc.query(LIST, window, (rs, n) -> new Row(rs.getLong("id"), rs.getString("question"),
                new ArrayList<>(), rs.getString("other_text"), rs.getBoolean("signed_in"),
                rs.getObject("created_at", LocalDateTime.class).toInstant(ZoneOffset.UTC)));
        if (rows.isEmpty()) {
            return rows;
        }
        Map<Long, Row> byId = new HashMap<>();
        rows.forEach(r -> byId.put(r.id(), r));
        jdbc.query(CHOICES, new MapSqlParameterSource("ids", byId.keySet()),
                rs -> {
                    byId.get(rs.getLong("feedback_id")).choices().add(rs.getString("choice"));
                });
        return rows.stream().map(r -> new Row(r.id(), r.question(), inCatalogOrder(r.question(), r.choices()),
                r.other(), r.signedIn(), r.createdAt())).toList();
    }

    long count() {
        Long n = jdbc.getJdbcTemplate().queryForObject("SELECT COUNT(*) FROM feedback", Long.class);
        return n == null ? 0 : n;
    }

    /** Question id → choice id → how many answers ticked it. */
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
        return choices.stream()
                .sorted((a, b) -> Integer.compare(rank(order, a), rank(order, b)))
                .toList();
    }

    private static int rank(List<String> order, String choice) {
        int i = order.indexOf(choice);
        return i < 0 ? Integer.MAX_VALUE : i;
    }
}
