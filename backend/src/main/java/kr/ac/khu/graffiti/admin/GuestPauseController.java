package kr.ac.khu.graffiti.admin;

import java.time.LocalDateTime;
import java.time.Clock;
import java.time.ZoneOffset;
import kr.ac.khu.graffiti.auth.Access;
import kr.ac.khu.graffiti.auth.AuthUser;
import kr.ac.khu.graffiti.auth.CurrentUser;
import kr.ac.khu.graffiti.auth.GuestGate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * "새 게스트 일시 중지" (18-anonymous §5.4, API.md §4): an admin stops or allows new guests. Existing guests keep
 * drawing. The switch lives in memory ({@link GuestGate}); each change is logged in {@code moderation_action}
 * (SEC-14).
 */
@RestController
class GuestPauseController {

    private static final Logger log = LoggerFactory.getLogger(GuestPauseController.class);

    record Pause(boolean paused) {
    }

    private final GuestGate gate;
    private final JdbcTemplate jdbc;
    private final Clock clock;

    GuestPauseController(GuestGate gate, JdbcTemplate jdbc, Clock clock) {
        this.gate = gate;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @GetMapping("/api/admin/guests/pause")
    Pause get(@CurrentUser(Access.ADMIN) AuthUser admin) {
        return new Pause(gate.isPaused());
    }

    @PutMapping("/api/admin/guests/pause")
    Pause set(@CurrentUser(Access.ADMIN) AuthUser admin, @RequestBody Pause body) {
        if (gate.isPaused() != body.paused()) {
            gate.setPaused(body.paused());
            jdbc.update("""
                    INSERT INTO moderation_action (actor_type, actor_id, action, created_at)
                    VALUES ('ADMIN', ?, ?, ?)""", admin.id(), body.paused() ? "PAUSE_GUESTS" : "RESUME_GUESTS",
                    LocalDateTime.ofInstant(clock.instant(), ZoneOffset.UTC));
            log.info("Admin {} {} new guests", admin.id(), body.paused() ? "paused" : "resumed");
        }
        return new Pause(gate.isPaused());
    }
}
