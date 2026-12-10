package kr.ac.khu.graffiti.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import kr.ac.khu.graffiti.support.IntegrationTest;
import kr.ac.khu.graffiti.user.Role;
import kr.ac.khu.graffiti.user.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.oauth2.client.oidc.userinfo.OidcUserRequest;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.core.OAuth2AccessToken;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.test.context.TestPropertySource;

/**
 * D-23, D-61: an {@code ADMIN_EMAILS} address becomes an admin only when Google is authoritative for it
 * (Gmail, or Workspace with a matching {@code hd}). Anyone else, a listed outside mailbox too, is refused (D-68).
 */
@TestPropertySource(properties =
        "graffiti.auth.admin-emails=Owner@Gmail.com,staff@khu.ac.kr,owner@naver.com")
class AdminEmailLoginIT extends IntegrationTest {

    @Autowired
    private KhuOidcUserService oidcUserService;

    @Autowired
    private ClientRegistrationRepository registrations;

    @Autowired
    private UserRepository users;

    private OidcUserRequest request(String sub, String hd, boolean verified, String email) {
        Map<String, Object> claims = new HashMap<>(Map.of("sub", sub, "email", email, "email_verified", verified));
        if (hd != null) {
            claims.put("hd", hd);
        }
        Instant now = Instant.now();
        OidcIdToken idToken = new OidcIdToken("id-token-" + sub, now, now.plusSeconds(300), claims);
        OAuth2AccessToken accessToken = new OAuth2AccessToken(
                OAuth2AccessToken.TokenType.BEARER, "access", now, now.plusSeconds(300));
        return new OidcUserRequest(registrations.findByRegistrationId("google"), accessToken, idToken);
    }

    private Role roleAfterLogin(String hd, String email) {
        String sub = "sub-" + UUID.randomUUID();
        oidcUserService.loadUser(request(sub, hd, true, email));
        return users.findByGoogleSub(sub).orElseThrow().getRole();
    }

    @Test
    void listedGmailAndWorkspaceEmailsLogInAsAdmin() {
        assertThat(roleAfterLogin(null, "owner@gmail.com")).isEqualTo(Role.ADMIN);
        assertThat(roleAfterLogin("khu.ac.kr", "staff@khu.ac.kr")).isEqualTo(Role.ADMIN);
    }

    @Test
    void listedEmailGoogleDoesNotOwnIsRefused() {
        // A consumer Google account made with an outside mailbox: verified once, but no hd. Not an admin, and
        // since D-68 nobody else logs in.
        assertRefused(null, "owner@naver.com");
    }

    @Test
    void unlistedEmailIsRefused() {
        assertRefused(null, "other@gmail.com");
        assertRefused("evil.com", "staff@khu.ac.kr");
    }

    private void assertRefused(String hd, String email) {
        String sub = "sub-" + UUID.randomUUID();
        assertThatThrownBy(() -> oidcUserService.loadUser(request(sub, hd, true, email)))
                .isInstanceOfSatisfying(OAuth2AuthenticationException.class, e -> assertThat(
                        e.getError().getErrorCode()).isEqualTo(KhuOidcUserService.ADMIN_ONLY));
        assertThat(users.findByGoogleSub(sub)).isEmpty();
    }

    @Test
    void unverifiedListedEmailIsRejected() {
        String sub = "sub-" + UUID.randomUUID();

        assertThatThrownBy(() -> oidcUserService.loadUser(request(sub, null, false, "owner@gmail.com")))
                .isInstanceOf(OAuth2AuthenticationException.class);
        assertThat(users.findByGoogleSub(sub)).isEmpty();
    }
}
