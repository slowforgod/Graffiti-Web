package kr.ac.khu.graffiti.doodle;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * Likes of doodles (DB.md §2 {@code doodle_like}, D-49). Runs on the request thread, never inside the page
 * queue (INV-02): a like is not page state (INV-01 lists what is).
 */
@Repository
class LikeQuery {

    /** Where a doodle is and whether it is on the canvas. */
    record Target(long id, long pageId, String status) {
    }

    private static final String TARGET = "SELECT id, page_id, status FROM doodle WHERE id = :id";

    // INSERT IGNORE: a second like by the same person is a no-op, not an error (the primary key holds).
    private static final String LIKE = """
            INSERT IGNORE INTO doodle_like (doodle_id, user_id, created_at) VALUES (:doodleId, :userId, :at)""";

    private static final String UNLIKE = "DELETE FROM doodle_like WHERE doodle_id = :doodleId AND user_id = :userId";

    private static final String COUNT = "SELECT COUNT(*) FROM doodle_like WHERE doodle_id = :doodleId";

    private static final String MINE = """
            SELECT l.doodle_id FROM doodle_like l JOIN doodle d ON d.id = l.doodle_id
            WHERE l.user_id = :userId AND d.page_id = :pageId AND d.status = 'PUBLISHED'
            ORDER BY l.doodle_id""";

    // Most liked first; ties go to the older doodle. Only doodles someone liked (D-50).
    private static final String TOP = """
            SELECT d.id, d.kind, d.bbox_x, d.bbox_y, d.bbox_w, d.bbox_h, d.payload, COUNT(*) AS likes
            FROM doodle_like l JOIN doodle d ON d.id = l.doodle_id
            WHERE d.page_id = :pageId AND d.status = 'PUBLISHED'
            GROUP BY d.id, d.kind, d.bbox_x, d.bbox_y, d.bbox_w, d.bbox_h, d.payload
            ORDER BY likes DESC, d.id ASC
            LIMIT :limit""";

    private static final String CHUNKS = """
            SELECT chunk_index FROM doodle_chunk WHERE doodle_id = :doodleId ORDER BY chunk_index""";

    private final NamedParameterJdbcTemplate jdbc;

    LikeQuery(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    Optional<Target> target(long doodleId) {
        return jdbc.query(TARGET, Map.of("id", doodleId),
                (rs, n) -> new Target(rs.getLong("id"), rs.getLong("page_id"), rs.getString("status")))
                .stream().findFirst();
    }

    /** True when the like was new. DATETIME columns hold UTC wall time, bound as {@code LocalDateTime}. */
    boolean like(long doodleId, long userId, Instant at) {
        MapSqlParameterSource params = new MapSqlParameterSource("doodleId", doodleId).addValue("userId", userId)
                .addValue("at", LocalDateTime.ofInstant(at, ZoneOffset.UTC));
        return jdbc.update(LIKE, params) == 1;
    }

    /** True when there was a like to take back. */
    boolean unlike(long doodleId, long userId) {
        return jdbc.update(UNLIKE, Map.of("doodleId", doodleId, "userId", userId)) == 1;
    }

    int count(long doodleId) {
        Integer n = jdbc.queryForObject(COUNT, Map.of("doodleId", doodleId), Integer.class);
        return n == null ? 0 : n;
    }

    /** The doodles on the canvas of {@code pageId} that {@code userId} likes. */
    List<Long> mine(long userId, long pageId) {
        return jdbc.queryForList(MINE, Map.of("userId", userId, "pageId", pageId), Long.class);
    }

    /** The {@code limit} most liked doodles on the canvas of {@code pageId}, in the chunk lookup's row shape. */
    List<ChunkDoodleQuery.Row> top(long pageId, int limit) {
        return jdbc.query(TOP, Map.of("pageId", pageId, "limit", limit), (rs, n) -> new ChunkDoodleQuery.Row(
                rs.getLong("id"), rs.getString("kind"), rs.getInt("bbox_x"), rs.getInt("bbox_y"),
                rs.getInt("bbox_w"), rs.getInt("bbox_h"), rs.getString("payload"), rs.getInt("likes")));
    }

    List<Integer> chunks(long doodleId) {
        return jdbc.queryForList(CHUNKS, Map.of("doodleId", doodleId), Integer.class);
    }
}
