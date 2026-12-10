package kr.ac.khu.graffiti.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import kr.ac.khu.graffiti.support.IntegrationTest;
import kr.ac.khu.graffiti.user.User;
import kr.ac.khu.graffiti.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.client.oidc.userinfo.OidcUserRequest;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.core.OAuth2AccessToken;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.test.context.TestPropertySource;

/**
 * The login path after Spring Security has validated Google's ID token: our user service with the
 * real Google registration and database, then the success and failure handlers.
 */
@ExtendWith(OutputCaptureExtension.class)
// Only admins log in with Google (D-68): the logins that should succeed use these addresses.
@TestPropertySource(properties = "graffiti.auth.admin-emails=flow@khu.ac.kr,log@khu.ac.kr")
class LoginFlowIT extends IntegrationTest {

    private static final String TOKEN_VALUE = "id-token-value-" + UUID.randomUUID();

    @Autowired
    private KhuOidcUserService oidcUserService;

    @Autowired
    private ClientRegistrationRepository registrations;

    @Autowired
    private UserRepository users;

    @Autowired
    private JdbcTemplate jdbc;

    private OidcUserRequest request(String sub, Object hd, Object verified, String email) {
        Map<String, Object> claims = new HashMap<>();
        claims.put("sub", sub);
        claims.put("email", email);
        if (hd != null) {
            claims.put("hd", hd);
        }
        if (verified != null) {
            claims.put("email_verified", verified);
        }
        Instant now = Instant.now();
        OidcIdToken idToken = new OidcIdToken(TOKEN_VALUE, now, now.plusSeconds(300), claims);
        OAuth2AccessToken accessToken = new OAuth2AccessToken(
                OAuth2AccessToken.TokenType.BEARER, "access", now, now.plusSeconds(300));
        return new OidcUserRequest(registrations.findByRegistrationId("google"), accessToken, idToken);
    }

    private int rowsFor(String sub) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE google_sub = ?", Integer.class, sub);
    }

    // AC-1, AC-2
    @Test
    void adminLoginCreatesOneAccountAndRedirectsToTheAdminScreen() throws Exception {
        String sub = "sub-" + UUID.randomUUID();
        String email = "flow@khu.ac.kr";

        OidcUser first = oidcUserService.loadUser(request(sub, "khu.ac.kr", true, email));
        MockHttpServletRequest http = new MockHttpServletRequest();
        MockHttpServletResponse response = new MockHttpServletResponse();
        new LoginSuccessHandler(new HttpSessionSecurityContextRepository()).onAuthenticationSuccess(http, response,
                new OAuth2AuthenticationToken(first, first.getAuthorities(), "google"));

        User user = users.findByGoogleSub(sub).orElseThrow();
        assertThat(user.getNickname()).matches("익명의 \\S+ #\\d{4}");
        assertThat(user.getCursorColor()).matches("#[0-9A-F]{6}");
        assertThat(response.getRedirectedUrl()).isEqualTo("/admin");

        oidcUserService.loadUser(request(sub, "khu.ac.kr", true, email));
        User again = users.findByGoogleSub(sub).orElseThrow();
        assertThat(rowsFor(sub)).isEqualTo(1);
        assertThat(again.getNickname()).isEqualTo(user.getNickname());
        assertThat(again.getCursorColor()).isEqualTo(user.getCursorColor());
    }

    // D-68: a verified Google account that is not an admin is refused and gets no account; others draw as guests.
    @ParameterizedTest
    @CsvSource(nullValues = "NULL", value = {
            "NULL,        gmail.com",
            "example.com, example.com",
            "khu.ac.kr,   khu.ac.kr",
            "NULL,        naver.com"})
    void otherVerifiedGoogleAccountsAreRefused(String hd, String domain) throws Exception {
        String sub = "sub-" + UUID.randomUUID();
        String email = "u-" + UUID.randomUUID() + "@" + domain;

        OAuth2AuthenticationException refused = org.junit.jupiter.api.Assertions.assertThrows(
                OAuth2AuthenticationException.class, () -> oidcUserService.loadUser(request(sub, hd, true, email)));

        assertThat(refused.getError().getErrorCode()).isEqualTo(KhuOidcUserService.ADMIN_ONLY);
        assertThat(rowsFor(sub)).isZero();
        MockHttpServletRequest http = new MockHttpServletRequest();
        http.getSession(true);
        MockHttpServletResponse response = new MockHttpServletResponse();
        new LoginFailureHandler().onAuthenticationFailure(http, response, refused);
        assertThat(http.getSession(false)).isNull();
        assertThat(response.getRedirectedUrl()).isEqualTo("/admin?loginError=ADMIN_ONLY");
    }

    // AC-3 (SEC-04, D-61): an unverified or missing email blocks the account.
    @ParameterizedTest
    @CsvSource(nullValues = "NULL", value = {
            "khu.ac.kr, false, a@khu.ac.kr",
            "NULL,      false, a@gmail.com",
            "NULL,      NULL,  a@gmail.com",
            "NULL,      true,  NULL"})
    void unverifiedLoginCreatesNoAccount(String hd, Boolean verified, String email) throws Exception {
        String sub = "sub-" + UUID.randomUUID();

        assertThatThrownBy(() -> oidcUserService.loadUser(request(sub, hd, verified, email)))
                .isInstanceOfSatisfying(OAuth2AuthenticationException.class, e -> assertThat(
                        e.getError().getErrorCode()).isEqualTo(KhuOidcUserService.EMAIL_NOT_VERIFIED));
        assertThat(rowsFor(sub)).isZero();

        MockHttpServletRequest http = new MockHttpServletRequest();
        http.getSession(true);
        MockHttpServletResponse response = new MockHttpServletResponse();
        try {
            oidcUserService.loadUser(request(sub, hd, verified, email));
        } catch (OAuth2AuthenticationException e) {
            new LoginFailureHandler().onAuthenticationFailure(http, response, e);
        }
        assertThat(http.getSession(false)).isNull();
        assertThat(response.getRedirectedUrl()).isEqualTo("/admin?loginError=EMAIL_NOT_VERIFIED");
    }

    // AC-12
    @Test
    void loginLogsCarryNoEmailTokenOrSubject(CapturedOutput output) throws Exception {
        String sub = "sub-" + UUID.randomUUID();
        String email = "log@khu.ac.kr";
        oidcUserService.loadUser(request(sub, "khu.ac.kr", true, email));
        String rejectedEmail = "rejected-" + UUID.randomUUID() + "@gmail.com";
        try {
            oidcUserService.loadUser(request(sub + "x", null, false, rejectedEmail));
        } catch (OAuth2AuthenticationException e) {
            new LoginFailureHandler().onAuthenticationFailure(
                    new MockHttpServletRequest(), new MockHttpServletResponse(), e);
        }

        assertThat(output.getAll())
                .contains("logged in", "Login rejected: EMAIL_NOT_VERIFIED")
                .doesNotContain(email, rejectedEmail, sub, TOKEN_VALUE);
    }
}
