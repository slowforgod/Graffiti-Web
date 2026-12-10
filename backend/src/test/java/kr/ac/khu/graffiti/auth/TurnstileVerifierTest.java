package kr.ac.khu.graffiti.auth;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;
import kr.ac.khu.graffiti.auth.TurnstileVerifier.Outcome;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** The siteverify answer decides; anything unreadable or slow is UNAVAILABLE (18-anonymous §6). */
class TurnstileVerifierTest {

    private HttpServer server;
    private final AtomicReference<String> answer = new AtomicReference<>();
    private final AtomicReference<Integer> status = new AtomicReference<>(200);
    private final AtomicReference<Long> delayMs = new AtomicReference<>(0L);
    private final AtomicReference<String> received = new AtomicReference<>();

    @BeforeEach
    void start() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/siteverify", exchange -> {
            received.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            try {
                Thread.sleep(delayMs.get());
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            byte[] body = answer.get().getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(status.get(), body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        server.start();
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    private TurnstileVerifier verifier(String secret) {
        return new TurnstileVerifier(URI.create("http://127.0.0.1:" + server.getAddress().getPort() + "/siteverify"),
                secret, Duration.ofMillis(500), List.of("https://khu-web-graffiti.com"), new ObjectMapper());
    }

    @Test
    void successForOurHostPassesAndSendsSecretAndToken() {
        answer.set("{\"success\":true,\"hostname\":\"khu-web-graffiti.com\"}");

        assertThat(verifier("s3cret").verify("tok+en")).isEqualTo(Outcome.PASSED);
        assertThat(received.get()).isEqualTo("secret=s3cret&response=tok%2Ben");
    }

    @Test
    void failureOrAnotherHostFails() {
        answer.set("{\"success\":false,\"error-codes\":[\"timeout-or-duplicate\"]}");
        assertThat(verifier("s").verify("t")).isEqualTo(Outcome.FAILED);

        answer.set("{\"success\":true,\"hostname\":\"evil.example\"}");
        assertThat(verifier("s").verify("t")).isEqualTo(Outcome.FAILED);
    }

    @Test
    void aMissingOrHugeTokenFailsWithoutAsking() {
        answer.set("{\"success\":true,\"hostname\":\"khu-web-graffiti.com\"}");

        assertThat(verifier("s").verify(null)).isEqualTo(Outcome.FAILED);
        assertThat(verifier("s").verify(" ")).isEqualTo(Outcome.FAILED);
        assertThat(verifier("s").verify("x".repeat(2049))).isEqualTo(Outcome.FAILED);
        assertThat(received.get()).isNull();
    }

    @Test
    void errorsUnreadableAnswersAndSlownessAreUnavailable() {
        answer.set("{}");
        status.set(500);
        assertThat(verifier("s").verify("t")).isEqualTo(Outcome.UNAVAILABLE);

        status.set(200);
        answer.set("not json");
        assertThat(verifier("s").verify("t")).isEqualTo(Outcome.UNAVAILABLE);

        answer.set("{\"success\":true,\"hostname\":\"khu-web-graffiti.com\"}");
        delayMs.set(1500L);
        assertThat(verifier("s").verify("t")).isEqualTo(Outcome.UNAVAILABLE);
    }

    @Test
    void noSecretMeansNoCheck() {
        assertThat(verifier(null).verify(null)).isEqualTo(Outcome.PASSED);
        assertThat(received.get()).isNull();
    }
}
