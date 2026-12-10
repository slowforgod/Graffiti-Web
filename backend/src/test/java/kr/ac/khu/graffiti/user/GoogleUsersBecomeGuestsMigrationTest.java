package kr.ac.khu.graffiti.user;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Connection;
import java.sql.DriverManager;
import java.util.List;
import java.util.Map;
import kr.ac.khu.graffiti.support.IntegrationTest;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;

/**
 * V13 (18-anonymous §5.5, AC-8) on a database of its own that stops at V12, holds old Google accounts, then moves
 * on: plain accounts lose their email and subject and become guests, admins stay, unconsented ones go.
 */
class GoogleUsersBecomeGuestsMigrationTest {

    private static final String SCHEMA = "v13_check";

    @Test
    void plainGoogleAccountsBecomeGuestsAndForgetTheirEmail() throws Exception {
        try (Connection root = DriverManager.getConnection(IntegrationTest.rootJdbcUrl(), "root",
                IntegrationTest.rootPassword())) {
            root.createStatement().execute("DROP DATABASE IF EXISTS " + SCHEMA);
            root.createStatement().execute("CREATE DATABASE " + SCHEMA);
        }
        String url = IntegrationTest.rootJdbcUrl().replaceFirst("/[^/?]*(\\?|$)", "/" + SCHEMA + "$1");
        SingleConnectionDataSource db = new SingleConnectionDataSource(url, "root", IntegrationTest.rootPassword(), true);
        try {
            Flyway.configure().dataSource(db).target(MigrationVersion.fromVersion("12")).load().migrate();
            JdbcTemplate jdbc = new JdbcTemplate(db);
            long user = insert(jdbc, "sub-user", "user@gmail.com", "USER", true);
            long admin = insert(jdbc, "sub-admin", "admin@gmail.com", "ADMIN", true);
            long fresh = insert(jdbc, "sub-fresh", "fresh@gmail.com", "USER", false);
            long banned = insert(jdbc, "sub-banned", "banned@gmail.com", "USER", false);
            jdbc.update("""
                    INSERT INTO moderation_action (actor_type, actor_id, action, target_user_id, created_at)
                    VALUES ('ADMIN', ?, 'BAN', ?, NOW(3))""", admin, banned);
            session(jdbc, "s-user", user);
            session(jdbc, "s-fresh", fresh);
            session(jdbc, "s-banned", banned);

            Flyway.configure().dataSource(db).load().migrate();

            Map<String, Object> plain = jdbc.queryForMap("SELECT kind, google_sub, email, nickname FROM users WHERE id = ?", user);
            assertThat(plain).containsEntry("kind", "GUEST").containsEntry("nickname", "nick-sub-user");
            assertThat(plain.get("google_sub")).isNull();
            assertThat(plain.get("email")).isNull();
            assertThat(jdbc.queryForMap("SELECT kind, email FROM users WHERE id = ?", admin))
                    .containsEntry("kind", "GOOGLE").containsEntry("email", "admin@gmail.com");
            // Never agreed, nothing points at it: gone. Never agreed but an admin acted on it: kept as a guest.
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE id = ?", Integer.class, fresh)).isZero();
            assertThat(jdbc.queryForMap("SELECT kind, email FROM users WHERE id = ?", banned))
                    .containsEntry("kind", "GUEST").containsEntry("email", null);
            List<String> sessions = jdbc.queryForList("SELECT PRIMARY_ID FROM SPRING_SESSION ORDER BY 1", String.class);
            assertThat(sessions).containsExactly("s-user");
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email IS NOT NULL OR google_sub IS NOT NULL",
                    Integer.class)).isEqualTo(1);
        } finally {
            db.destroy();
            try (Connection root = DriverManager.getConnection(IntegrationTest.rootJdbcUrl(), "root",
                    IntegrationTest.rootPassword())) {
                root.createStatement().execute("DROP DATABASE IF EXISTS " + SCHEMA);
            }
        }
    }

    private static long insert(JdbcTemplate jdbc, String sub, String email, String role, boolean consented) {
        jdbc.update("""
                INSERT INTO users (google_sub, email, nickname, cursor_color, role, privacy_consented_at, created_at)
                VALUES (?, ?, ?, '#000000', ?, ?, NOW(3))""", sub, email, "nick-" + sub, role,
                consented ? java.sql.Timestamp.valueOf("2026-12-01 00:00:00") : null);
        return jdbc.queryForObject("SELECT id FROM users WHERE google_sub = ?", Long.class, sub);
    }

    private static void session(JdbcTemplate jdbc, String id, long userId) {
        jdbc.update("""
                INSERT INTO SPRING_SESSION (PRIMARY_ID, SESSION_ID, CREATION_TIME, LAST_ACCESS_TIME,
                  MAX_INACTIVE_INTERVAL, EXPIRY_TIME, PRINCIPAL_NAME)
                VALUES (?, ?, 0, 0, 60, 99999999999999, ?)""", id, id + "-sid", Long.toString(userId));
    }
}
