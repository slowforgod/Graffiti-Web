package kr.ac.khu.graffiti.auth;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import kr.ac.khu.graffiti.config.GraffitiProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Cloudflare Turnstile server check for a new guest (18-anonymous §5.1, D-68): {@code POST siteverify} with the
 * secret and the widget's token. Passes only on {@code success: true} for one of our hosts. A timeout, a non-200
 * status or an unreadable body is {@link Outcome#UNAVAILABLE}. With no secret configured every token passes.
 * Logs the outcome only, never the token or the secret (SEC-13).
 */
@Component
public class TurnstileVerifier {

    public enum Outcome { PASSED, FAILED, UNAVAILABLE }

    private static final Logger log = LoggerFactory.getLogger(TurnstileVerifier.class);
    /** Cloudflare's limit for a token. */
    private static final int MAX_TOKEN_LENGTH = 2048;

    private final URI verifyUrl;
    private final String secret;
    private final Duration timeout;
    private final Set<String> hosts;
    private final ObjectMapper json;
    private final HttpClient http;

    @Autowired
    TurnstileVerifier(GraffitiProperties props, ObjectMapper json) {
        this(URI.create(props.guest().turnstile().verifyUrl()),
                props.guest().turnstile().enabled() ? props.guest().turnstile().secretKey() : null,
                props.guest().turnstile().timeout(), props.web().allowedOrigins(), json);
    }

    TurnstileVerifier(URI verifyUrl, String secret, Duration timeout, List<String> allowedOrigins, ObjectMapper json) {
        this.verifyUrl = verifyUrl;
        this.secret = secret;
        this.timeout = timeout;
        this.hosts = allowedOrigins.stream().map(o -> URI.create(o).getHost()).collect(Collectors.toUnmodifiableSet());
        this.json = json;
        this.http = HttpClient.newBuilder().connectTimeout(timeout).build();
    }

    public Outcome verify(String token) {
        if (secret == null) {
            return Outcome.PASSED;
        }
        if (token == null || token.isBlank() || token.length() > MAX_TOKEN_LENGTH) {
            return Outcome.FAILED;
        }
        String form = "secret=" + URLEncoder.encode(secret, StandardCharsets.UTF_8)
                + "&response=" + URLEncoder.encode(token, StandardCharsets.UTF_8);
        HttpRequest request = HttpRequest.newBuilder(verifyUrl)
                .timeout(timeout)
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(form, StandardCharsets.UTF_8))
                .build();
        try {
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                log.warn("Turnstile check unavailable: HTTP {}", response.statusCode());
                return Outcome.UNAVAILABLE;
            }
            JsonNode body = json.readTree(response.body());
            if (!body.path("success").isBoolean()) {
                log.warn("Turnstile check unavailable: unreadable answer");
                return Outcome.UNAVAILABLE;
            }
            boolean passed = body.path("success").asBoolean() && hosts.contains(body.path("hostname").asText());
            log.info("Turnstile check {}", passed ? "passed" : "failed");
            return passed ? Outcome.PASSED : Outcome.FAILED;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Outcome.UNAVAILABLE;
        } catch (Exception e) {
            log.warn("Turnstile check unavailable: {}", e.getClass().getSimpleName());
            return Outcome.UNAVAILABLE;
        }
    }
}
