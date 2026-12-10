package kr.ac.khu.graffiti.auth;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;
import kr.ac.khu.graffiti.support.MutableClock;
import kr.ac.khu.graffiti.support.WebIntegrationTest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;

/** Becoming a guest through real HTTP and Spring Session JDBC (18-anonymous AC-1..3, SEC-03, D-68). */
class GuestIT extends WebIntegrationTest {

    @LocalServerPort
    private int port;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private MutableClock clock;

    @Autowired
    private GuestGate gate;

    @Autowired
    private ObjectMapper json;

    private final HttpClient client = HttpClient.newBuilder()
            .followRedirects(HttpClient.Redirect.NEVER)
            .proxy(HttpClient.Builder.NO_PROXY)
            .build();

    private String xsrf;

    @BeforeEach
    void aNewMinuteAndAToken() throws Exception {
        clock.advance(Duration.ofMinutes(1));
        xsrf = value(setCookie(send(request("/api/me").GET(), null, false), "XSRF-TOKEN"));
    }

    @AfterEach
    void unpause() {
        gate.setPaused(false);
    }

    @Test
    void aVisitorBecomesAGuestWhoMayDrawAndTheSessionKeepsIt() throws Exception {
        HttpResponse<String> res = guest(null, true);

        assertThat(res.statusCode()).isEqualTo(200);
        JsonNode me = json.readTree(res.body());
        assertThat(me.path("authenticated").asBoolean()).isTrue();
        assertThat(me.path("guest").asBoolean()).isTrue();
        assertThat(me.path("consentRequired").asBoolean()).isFalse();
        assertThat(me.has("email")).isFalse();
        String session = value(setCookie(res, "SESSION"));
        long id = me.path("id").asLong();

        Map<String, Object> row = jdbc.queryForMap("SELECT kind, google_sub, email, role FROM users WHERE id = ?", id);
        assertThat(row).containsEntry("kind", "GUEST").containsEntry("role", "USER");
        assertThat(row.get("google_sub")).isNull();
        assertThat(row.get("email")).isNull();

        JsonNode again = json.readTree(send(request("/api/me").GET(), session, false).body());
        assertThat(again.path("id").asLong()).isEqualTo(id);
        // A guest has the author access every write needs (SEC-07 unchanged).
        assertThat(send(request("/api/test/author").POST(HttpRequest.BodyPublishers.noBody()), session, true)
                .statusCode()).isEqualTo(200);
    }

    @Test
    void askingTwiceWithTheSameSessionKeepsOneGuest() throws Exception {
        HttpResponse<String> first = guest(null, true);
        String session = value(setCookie(first, "SESSION"));
        long id = json.readTree(first.body()).path("id").asLong();
        int before = guests();

        HttpResponse<String> second = guest(session, true);

        assertThat(second.statusCode()).isEqualTo(200);
        assertThat(json.readTree(second.body()).path("id").asLong()).isEqualTo(id);
        assertThat(guests()).isEqualTo(before);
    }

    @Test
    void noCsrfTokenNoGuest() throws Exception {
        int before = guests();

        HttpResponse<String> res = guest(null, false);

        assertThat(res.statusCode()).isEqualTo(403);
        assertThat(errorCode(res)).isEqualTo("CSRF_INVALID");
        assertThat(guests()).isEqualTo(before);
    }

    @Test
    void aPauseStopsNewGuests() throws Exception {
        gate.setPaused(true);
        int before = guests();

        HttpResponse<String> res = guest(null, true);

        assertThat(res.statusCode()).isEqualTo(503);
        assertThat(errorCode(res)).isEqualTo("GUEST_PAUSED");
        assertThat(guests()).isEqualTo(before);
    }

    // AC-3: "이 기기 기록 모두 지우기" is the withdrawal path; a banned guest leaves no ban hash (no Google subject).
    @Test
    void aBannedGuestClearsEverythingAndLeavesNothing() throws Exception {
        HttpResponse<String> res = guest(null, true);
        String session = value(setCookie(res, "SESSION"));
        long id = json.readTree(res.body()).path("id").asLong();
        jdbc.update("UPDATE users SET banned_at = NOW(3) WHERE id = ?", id);
        int bans = jdbc.queryForObject("SELECT COUNT(*) FROM banned_account", Integer.class);

        HttpResponse<String> gone = send(request("/api/me").DELETE(), session, true);

        assertThat(gone.statusCode()).isEqualTo(204);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE id = ?", Integer.class, id)).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM banned_account", Integer.class)).isEqualTo(bans);
    }

    private int guests() {
        return jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE kind = 'GUEST'", Integer.class);
    }

    private HttpResponse<String> guest(String session, boolean csrfHeader) throws Exception {
        return send(request("/api/guest").header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString("{\"turnstileToken\":\"any\"}")), session, csrfHeader);
    }

    private HttpRequest.Builder request(String path) {
        return HttpRequest.newBuilder(URI.create("http://localhost:" + port + path));
    }

    private HttpResponse<String> send(HttpRequest.Builder request, String session, boolean csrfHeader)
            throws Exception {
        StringBuilder cookie = new StringBuilder();
        if (session != null) {
            cookie.append("SESSION=").append(session).append("; ");
        }
        if (xsrf != null) {
            cookie.append("XSRF-TOKEN=").append(xsrf);
            if (csrfHeader) {
                request.header("X-XSRF-TOKEN", xsrf);
            }
        }
        if (!cookie.isEmpty()) {
            request.header("Cookie", cookie.toString());
        }
        return client.send(request.build(), HttpResponse.BodyHandlers.ofString());
    }

    private String errorCode(HttpResponse<String> res) throws Exception {
        return json.readTree(res.body()).path("error").path("code").asText();
    }

    private static String setCookie(HttpResponse<?> res, String name) {
        return res.headers().allValues("Set-Cookie").stream()
                .filter(c -> c.startsWith(name + "=")).findFirst().orElse(null);
    }

    private static String value(String setCookie) {
        return setCookie.substring(setCookie.indexOf('=') + 1, setCookie.indexOf(';'));
    }
}
