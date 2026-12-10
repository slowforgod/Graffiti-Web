package kr.ac.khu.graffiti.support;

import java.time.Instant;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.test.context.TestPropertySource;
import org.testcontainers.containers.MySQLContainer;

/**
 * Base for integration tests: one MySQL 8.4 container for the whole run and a movable clock.
 * Subclasses share one Spring context when they add no other configuration.
 *
 * <p>The moderation checks are stubs until the criteria are settled, so the shipped default would hold every
 * doodle; tests publish unchecked ones like 06 did and stub {@code ModerationService} to test the other results.
 * The REST request caps are lifted; {@code ApiGuardsIT} tests them. So is the cap on UNCHECKED posts.
 */
@SpringBootTest
// The test clock stands still, so a per-second request cap would count a whole test as one second.
// The cooldown is off by default for now; the tests keep D-12's 30 minutes so its rules stay covered.
// There is no ML server in tests: SHADOW keeps a drawing's detail free of the ML path's ERROR (MlShadowIT tests it).
@TestPropertySource(properties = {"graffiti.moderation.unchecked=PUBLISH", "graffiti.post-cooldown=30m",
        "graffiti.moderation.ml.mode=SHADOW",
        "graffiti.web.admin-requests-per-second=100000", "graffiti.web.write-requests-per-second=100000",
        // Tests publish many stub-checked (UNCHECKED) doodles; the D-68 cap has its own tests (UncheckedBurstTest).
        "graffiti.moderation.unchecked-burst.max=100000"})
@Import(IntegrationTest.ClockConfig.class)
public abstract class IntegrationTest {

    @ServiceConnection
    protected static final MySQLContainer<?> MYSQL = new MySQLContainer<>("mysql:8.4");

    static {
        MYSQL.start();
    }

    /** The shared MySQL as root, for tests that need a database of their own (migration tests). */
    public static String rootJdbcUrl() {
        return MYSQL.getJdbcUrl();
    }

    public static String rootPassword() {
        return MYSQL.getPassword();
    }

    @TestConfiguration(proxyBeanMethods = false)
    public static class ClockConfig {

        @Bean
        @Primary
        MutableClock testClock() {
            return new MutableClock(Instant.parse("2026-10-01T00:00:00Z"));
        }
    }
}
