package kr.ac.khu.graffiti.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.autoconfigure.validation.ValidationAutoConfiguration;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Configuration;

class GraffitiPropertiesTest {

    @Configuration(proxyBeanMethods = false)
    @EnableConfigurationProperties(GraffitiProperties.class)
    static class Config {
    }

    // Loads the real application.yml so the test checks the shipped defaults, not a copy.
    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withInitializer(new ConfigDataApplicationContextInitializer())
            .withConfiguration(AutoConfigurations.of(ValidationAutoConfiguration.class))
            .withUserConfiguration(Config.class);

    @Test
    void bindsArchitectureDefaults() {
        runner.run(context -> {
            assertThat(context).hasNotFailed();
            GraffitiProperties p = context.getBean(GraffitiProperties.class);

            assertThat(p.canvas().width()).isEqualTo(7680);
            assertThat(p.canvas().height()).isEqualTo(4320);
            assertThat(p.canvas().zoomMin()).isEqualTo(0.25);
            assertThat(p.canvas().zoomMax()).isEqualTo(4.0);
            assertThat(p.canvas().chunkSize()).isEqualTo(480);
            assertThat(p.canvas().cellSize()).isEqualTo(48);

            assertThat(p.page().countdownThreshold()).isEqualTo(0.70);
            assertThat(p.page().countdownDuration()).isEqualTo(Duration.ofHours(6));
            assertThat(p.page().maxLifetime()).isEqualTo(Duration.ofDays(7));
            assertThat(p.page().countdownWarning()).isEqualTo(Duration.ofMinutes(5));

            assertThat(p.doodle().maxBbox()).isEqualTo(1024);
            assertThat(p.doodle().maxDrawingBbox()).isEqualTo(1024);
            assertThat(p.query().topLiked()).isEqualTo(5);
            assertThat(p.doodle().maxPayloadBytes()).isEqualTo(2_097_152);
            assertThat(p.doodle().palette()).hasSize(12);
            assertThat(p.doodle().strokeWidth())
                    .isEqualTo(new GraffitiProperties.StrokeWidth(2, 16, 4));
            assertThat(p.doodle().fontSizeMin()).isEqualTo(10);
            assertThat(p.doodle().fontSizeMax()).isEqualTo(1024);
            assertThat(p.doodle().defaultFontSize()).isEqualTo(24);
            assertThat(p.doodle().draftIdleTimeout()).isEqualTo(Duration.ofMinutes(10));

            assertThat(p.postCooldown()).isEqualTo(Duration.ofMinutes(1));
            assertThat(p.moderation().uncheckedBurst())
                    .isEqualTo(new GraffitiProperties.UncheckedBurst(Duration.ofMinutes(10), 20));
            assertThat(p.guest().creationsPerMinute()).isEqualTo(60);

            assertThat(p.realtime().maxMessagesPerSecond()).isEqualTo(20);
            assertThat(p.realtime().maxSubscriptions()).isEqualTo(145);
            assertThat(p.realtime().inboundMessageMaxBytes()).isEqualTo(65_536);
            assertThat(p.realtime().cursorInterval()).isEqualTo(Duration.ofMillis(100));
            assertThat(p.realtime().draftInterval()).isEqualTo(Duration.ofMillis(100));
            assertThat(p.realtime().heartbeat()).isEqualTo(Duration.ofSeconds(10));

            assertThat(p.query().maxChunks()).isEqualTo(144);
            assertThat(p.query().maxBatchDelete()).isEqualTo(50);
            assertThat(p.query().adminPageSizeMax()).isEqualTo(100);

            assertThat(p.moderation().timeout()).isEqualTo(Duration.ofSeconds(5));
            assertThat(p.moderation().unchecked()).isEqualTo(GraffitiProperties.UncheckedPolicy.HOLD);
            assertThat(p.moderation().textChecks())
                    .containsExactly("personal-info", "word-filter", "chatkhu", "openai-text");
            assertThat(p.moderation().drawingChecks()).containsExactly("openai-image");
            assertThat(p.moderation().shrinkFontSize()).isEqualTo(10);
            assertThat(p.moderation().chatkhu().baseUrl())
                    .isEqualTo("https://factchat-cloud.mindlogic.ai/v1/gateway");
            assertThat(p.moderation().chatkhu().model()).isEqualTo("gpt-5.6-luna");
            assertThat(p.moderation().chatkhu().timeout()).isEqualTo(Duration.ofSeconds(3));
            assertThat(p.moderation().openai().baseUrl()).isEqualTo("https://api.openai.com/v1");
            assertThat(p.moderation().openai().model()).isEqualTo("omni-moderation-latest");
            assertThat(p.moderation().openai().timeout()).isEqualTo(Duration.ofSeconds(3));
            assertThat(p.moderation().ml().mode()).isEqualTo(GraffitiProperties.MlMode.ENFORCE);
            assertThat(p.moderation().ml().baseUrl()).isEqualTo("http://ml:8000");
            assertThat(p.moderation().ml().timeout()).isEqualTo(Duration.ofSeconds(3));
            assertThat(p.moderation().ml().maxInFlight()).isEqualTo(4);
            assertThat(p.moderation().ml().renderMaxSide()).isEqualTo(1024);

            assertThat(p.auth().sessionTimeout()).isEqualTo(Duration.ofDays(30));
            assertThat(p.auth().nicknameMaxAttempts()).isEqualTo(10);

            assertThat(p.web().adminRequestsPerSecond()).isEqualTo(20);
            assertThat(p.web().writeRequestsPerSecond()).isEqualTo(10);
        });
    }

    @Test
    void readsAdminEmailsAndOriginsFromEnvironmentStyleProperties() {
        runner.withPropertyValues(
                        "ADMIN_EMAILS=a@khu.ac.kr,b@khu.ac.kr",
                        "APP_ORIGIN=https://graffiti.example")
                .run(context -> {
                    GraffitiProperties p = context.getBean(GraffitiProperties.class);
                    assertThat(p.auth().adminEmails()).isEqualTo(List.of("a@khu.ac.kr", "b@khu.ac.kr"));
                    assertThat(p.web().allowedOrigins()).isEqualTo(List.of("https://graffiti.example"));
                });
    }

    @Test
    void rejectsThresholdAboveOne() {
        assertStartupFails("graffiti.page.countdown-threshold=1.5");
    }

    @Test
    void rejectsEmptyPalette() {
        assertStartupFails("graffiti.doodle.palette=");
    }

    @Test
    void rejectsNonHexPaletteColor() {
        assertStartupFails("graffiti.doodle.palette[0]=red");
    }

    @Test
    void rejectsSubscriptionsThatCannotHoldEveryLoadedChunkAndThePageTopic() {
        // A view loads up to max-chunks chunk topics and the page's meta topic on one connection.
        runner.withPropertyValues("graffiti.query.max-chunks=144", "graffiti.realtime.max-subscriptions=144")
                .run(context -> assertThat(context).hasFailed());
        runner.withPropertyValues("graffiti.query.max-chunks=144", "graffiti.realtime.max-subscriptions=145")
                .run(context -> assertThat(context).hasNotFailed());
    }

    @Test
    void rejectsZoomMinAboveZoomMax() {
        assertStartupFails("graffiti.canvas.zoom-min=5");
    }

    @Test
    void rejectsChunkSizeNotMultipleOfCellSize() {
        assertStartupFails("graffiti.canvas.chunk-size=500");
    }

    @Test
    void rejectsCanvasNotMultipleOfChunkSize() {
        assertStartupFails("graffiti.canvas.width=7000");
    }

    @Test
    void rejectsNegativeCooldown() {
        assertStartupFails("graffiti.post-cooldown=-1s");
    }

    @Test
    void rejectsNonPositiveSessionTimeout() {
        assertStartupFails("graffiti.auth.session-timeout=0s");
    }

    @Test
    void rejectsAFontSizeRangeThatIsOutOfOrderOrPastTheBox() {
        assertStartupFails("graffiti.doodle.default-font-size=9");
        assertStartupFails("graffiti.doodle.default-font-size=1025");
        assertStartupFails("graffiti.doodle.font-size-max=1025");
    }

    @Test
    void rejectsDefaultFontOutsideTheList() {
        assertStartupFails("graffiti.doodle.default-font=comic-sans");
    }

    @Test
    void rejectsATextWidthBelowTheFontSize() {
        assertStartupFails("graffiti.doodle.text-width-percent=99");
    }

    @Test
    void rejectsAFreeColourAlphaOutsideOneTo255() {
        assertStartupFails("graffiti.doodle.min-color-alpha=0");
        assertStartupFails("graffiti.doodle.min-color-alpha=256");
    }

    @Test
    void rejectsShrinkFontSizeOutsideTheRange() {
        assertStartupFails("graffiti.moderation.shrink-font-size=9");
    }

    @Test
    void rejectsNonPositiveChatKhuTimeout() {
        assertStartupFails("graffiti.moderation.chatkhu.timeout=0s");
    }

    @Test
    void rejectsUnknownMlMode() {
        assertStartupFails("graffiti.moderation.ml.mode=ON");
    }

    private void assertStartupFails(String property) {
        runner.withPropertyValues(property).run(context -> assertThat(context).hasFailed());
    }
}
