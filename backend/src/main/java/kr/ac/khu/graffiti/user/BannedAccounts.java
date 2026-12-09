package kr.ac.khu.graffiti.user;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.HexFormat;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * Bans kept after a banned user withdrew (D-65), keyed by the SHA-256 of the Google subject in lower-case hex, the
 * same value MySQL's {@code SHA2(google_sub, 256)} gives when the withdrawal writes the row.
 */
@Repository
class BannedAccounts {

    record Ban(Instant at, String reason) {
    }

    private final JdbcTemplate jdbc;

    BannedAccounts(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    Optional<Ban> find(String googleSub) {
        return jdbc.query("SELECT banned_at, ban_reason FROM banned_account WHERE sub_hash = ?",
                (rs, n) -> new Ban(rs.getObject("banned_at", LocalDateTime.class).toInstant(ZoneOffset.UTC),
                        rs.getString("ban_reason")), hash(googleSub)).stream().findFirst();
    }

    static String hash(String googleSub) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(googleSub.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 is always available", e);
        }
    }
}
