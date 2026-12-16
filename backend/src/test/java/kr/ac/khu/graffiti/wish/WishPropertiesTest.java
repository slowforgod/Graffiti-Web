package kr.ac.khu.graffiti.wish;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.autoconfigure.validation.ValidationAutoConfiguration;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Configuration;

/** W-14 (INV-10 for wishes): the shipped values bind, and wrong ones stop the application. */
class WishPropertiesTest {

    @Configuration(proxyBeanMethods = false)
    @EnableConfigurationProperties(WishProperties.class)
    static class Config {
    }

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withInitializer(new ConfigDataApplicationContextInitializer())
            .withConfiguration(AutoConfigurations.of(ValidationAutoConfiguration.class))
            .withUserConfiguration(Config.class);

    @Test
    void bindsTheShippedValues() {
        runner.run(context -> {
            assertThat(context).hasNotFailed();
            WishProperties p = context.getBean(WishProperties.class);
            assertThat(p.opensAt().toInstant()).isEqualTo(Instant.parse("2026-12-16T21:00:00Z"));
            assertThat(p.closesAt().toInstant()).isEqualTo(Instant.parse("2026-12-31T15:00:00Z"));
            assertThat(p.rootRedirect()).isTrue();
            assertThat(p.maxLength()).isEqualTo(50);
            assertThat(p.maxCodePoints()).isEqualTo(500);
            assertThat(p.maxPerGuest()).isEqualTo(3);
            assertThat(p.createsPerMinute()).isEqualTo(20);
            assertThat(p.pollInterval()).isEqualTo(Duration.ofSeconds(10));
            assertThat(p.tree()).isEqualTo(new WishProperties.Tree(100, 10, 5));
            assertThat(p.keywords()).isEqualTo(new WishProperties.Keywords(30, 20, 65536));
        });
    }

    @Test
    void refusesOpeningAfterClosing() {
        runner.withPropertyValues("graffiti.wish.opens-at=2027-01-02T00:00:00+09:00")
                .run(context -> assertThat(context).hasFailed());
    }

    @Test
    void refusesMoreThanNineWishesPerGuest() {
        runner.withPropertyValues("graffiti.wish.max-per-guest=10").run(context -> assertThat(context).hasFailed());
    }
}
