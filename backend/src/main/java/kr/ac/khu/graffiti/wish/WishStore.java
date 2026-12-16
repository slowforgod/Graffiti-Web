package kr.ac.khu.graffiti.wish;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

/** The {@code wish}, {@code wish_action} and {@code wish_keyword_report} tables (christmas DB.md). Parameters only (SEC-01). */
@Repository
class WishStore {

    enum Status { ACTIVE, HIDDEN }

    record Wish(long id, long userId, int slot, String text, Status status, Instant createdAt, Instant updatedAt,
            Instant editedAt) {
    }

    record Hanging(long id, String text) {
    }

    record Action(String action, Instant at, String actor) {
    }

    record StoredReport(Instant asOf, int total, String keywordsJson) {
    }

    private static final String COLUMNS = "id, user_id, slot, text, status, created_at, updated_at, edited_at";

    private final NamedParameterJdbcTemplate jdbc;

    WishStore(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    List<Hanging> hanging() {
        return jdbc.query("SELECT id, text FROM wish WHERE status = 'ACTIVE' ORDER BY id",
                (rs, n) -> new Hanging(rs.getLong("id"), rs.getString("text")));
    }

    List<Wish> mine(long userId) {
        return jdbc.query("SELECT " + COLUMNS + " FROM wish WHERE user_id = :userId ORDER BY id",
                new MapSqlParameterSource("userId", userId), WishStore::wish);
    }

    Optional<Wish> find(long id) {
        return jdbc.query("SELECT " + COLUMNS + " FROM wish WHERE id = :id", new MapSqlParameterSource("id", id),
                WishStore::wish).stream().findFirst();
    }

    /** Throws {@link org.springframework.dao.DuplicateKeyException} when someone took the slot first (W-05). */
    long insert(long userId, int slot, String text, Instant at) {
        GeneratedKeyHolder key = new GeneratedKeyHolder();
        jdbc.update("""
                INSERT INTO wish (user_id, slot, text, status, created_at, updated_at)
                VALUES (:userId, :slot, :text, 'ACTIVE', :at, :at)""",
                new MapSqlParameterSource("userId", userId).addValue("slot", slot).addValue("text", text)
                        .addValue("at", utc(at)), key, new String[] {"id"});
        return key.getKey().longValue();
    }

    boolean edit(long id, long userId, String text, Instant at) {
        return jdbc.update("""
                UPDATE wish SET text = :text, edited_at = :at, updated_at = :at
                WHERE id = :id AND user_id = :userId AND status = 'ACTIVE'""",
                new MapSqlParameterSource("id", id).addValue("userId", userId).addValue("text", text)
                        .addValue("at", utc(at))) == 1;
    }

    boolean delete(long id, long userId) {
        return jdbc.update("DELETE FROM wish WHERE id = :id AND user_id = :userId AND status = 'ACTIVE'",
                new MapSqlParameterSource("id", id).addValue("userId", userId)) == 1;
    }

    boolean hasHanging(long userId) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
                "SELECT EXISTS(SELECT 1 FROM wish WHERE user_id = :userId AND status = 'ACTIVE')",
                new MapSqlParameterSource("userId", userId), Boolean.class));
    }

    /** Hides or restores from {@code from} only, and records who did it in the same transaction (W-11). */
    @Transactional
    boolean changeStatus(long id, Status from, Status to, long adminId, Instant at) {
        int changed = jdbc.update("UPDATE wish SET status = :to, updated_at = :at WHERE id = :id AND status = :from",
                new MapSqlParameterSource("id", id).addValue("from", from.name()).addValue("to", to.name())
                        .addValue("at", utc(at)));
        if (changed == 0) {
            return false;
        }
        jdbc.update("INSERT INTO wish_action (wish_id, action, actor_id, created_at) VALUES (:id, :action, :actor, :at)",
                new MapSqlParameterSource("id", id).addValue("action", to == Status.HIDDEN ? "HIDE" : "RESTORE")
                        .addValue("actor", adminId).addValue("at", utc(at)));
        return true;
    }

    List<Action> actions(long wishId) {
        return jdbc.query("""
                SELECT a.action, a.created_at, u.email FROM wish_action a LEFT JOIN users u ON u.id = a.actor_id
                WHERE a.wish_id = :id ORDER BY a.id""", new MapSqlParameterSource("id", wishId),
                (rs, n) -> new Action(rs.getString("action"), instant(rs, "created_at"), rs.getString("email")));
    }

    /** {@code query}: null for every wish, otherwise wishes whose text contains it as plain letters. */
    List<Wish> adminPage(String query, int page, int size) {
        return jdbc.query("SELECT " + COLUMNS + " FROM wish" + where(query)
                        + " ORDER BY updated_at DESC, id DESC LIMIT :limit OFFSET :offset",
                search(query).addValue("limit", size).addValue("offset", (long) page * size), WishStore::wish);
    }

    long adminCount(String query) {
        Long count = jdbc.queryForObject("SELECT COUNT(*) FROM wish" + where(query), search(query), Long.class);
        return count == null ? 0 : count;
    }

    void saveReport(KeywordReportParser.Report report, String keywordsJson, long adminId, Instant at) {
        jdbc.update("""
                INSERT INTO wish_keyword_report (as_of, total, keywords, uploaded_by, created_at)
                VALUES (:asOf, :total, :keywords, :admin, :at)""",
                new MapSqlParameterSource("asOf", utc(report.asOf())).addValue("total", report.total())
                        .addValue("keywords", keywordsJson).addValue("admin", adminId).addValue("at", utc(at)));
    }

    Optional<StoredReport> latestReport() {
        return jdbc.query("SELECT as_of, total, keywords FROM wish_keyword_report ORDER BY id DESC LIMIT 1",
                (rs, n) -> new StoredReport(instant(rs, "as_of"), rs.getInt("total"), rs.getString("keywords")))
                .stream().findFirst();
    }

    private static String where(String query) {
        return query == null ? "" : " WHERE text LIKE CONCAT('%', :q, '%') ESCAPE '!'";
    }

    private static MapSqlParameterSource search(String query) {
        MapSqlParameterSource params = new MapSqlParameterSource();
        if (query != null) {
            params.addValue("q", query.replace("!", "!!").replace("%", "!%").replace("_", "!_"));
        }
        return params;
    }

    private static Wish wish(ResultSet rs, int n) throws SQLException {
        return new Wish(rs.getLong("id"), rs.getLong("user_id"), rs.getInt("slot"), rs.getString("text"),
                Status.valueOf(rs.getString("status")), instant(rs, "created_at"), instant(rs, "updated_at"),
                instant(rs, "edited_at"));
    }

    private static Instant instant(ResultSet rs, String column) throws SQLException {
        LocalDateTime value = rs.getObject(column, LocalDateTime.class);
        return value == null ? null : value.toInstant(ZoneOffset.UTC);
    }

    private static LocalDateTime utc(Instant at) {
        return LocalDateTime.ofInstant(at, ZoneOffset.UTC);
    }
}
