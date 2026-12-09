package kr.ac.khu.graffiti.auth;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;

class GoogleAccountVerifierTest {

    private final GoogleAccountVerifier verifier = new GoogleAccountVerifier();

    private static Map<String, Object> claims(Object hd, Object verified, Object email) {
        Map<String, Object> claims = new HashMap<>();
        claims.put("sub", "1");
        if (hd != null) {
            claims.put("hd", hd);
        }
        if (verified != null) {
            claims.put("email_verified", verified);
        }
        if (email != null) {
            claims.put("email", email);
        }
        return claims;
    }

    @Test
    void allowsAnyVerifiedGoogleAccount() {
        assertThat(verifier.isAllowed(claims("khu.ac.kr", true, "a@khu.ac.kr"))).isTrue();
        assertThat(verifier.isAllowed(claims(null, true, "a@gmail.com"))).isTrue();
        assertThat(verifier.isAllowed(claims("example.com", true, "a@example.com"))).isTrue();
        assertThat(verifier.isAllowed(claims(null, true, "a@naver.com"))).isTrue();
    }

    @Test
    void rejectsUnverifiedOrMissingEmailVerified() {
        assertThat(verifier.isAllowed(claims(null, false, "a@gmail.com"))).isFalse();
        assertThat(verifier.isAllowed(claims(null, null, "a@gmail.com"))).isFalse();
        assertThat(verifier.isAllowed(claims(null, "true", "a@gmail.com"))).isFalse();
    }

    @Test
    void rejectsMissingOrBlankEmail() {
        assertThat(verifier.isAllowed(claims(null, true, null))).isFalse();
        assertThat(verifier.isAllowed(claims(null, true, " "))).isFalse();
        assertThat(verifier.isAllowed(claims(null, true, 42))).isFalse();
    }

    @Test
    void googleIsAuthoritativeForGmailAndForWorkspaceWithMatchingHd() {
        assertThat(verifier.isGoogleAuthoritative(claims(null, true, "Owner@Gmail.com"))).isTrue();
        assertThat(verifier.isGoogleAuthoritative(claims("khu.ac.kr", true, "a@khu.ac.kr"))).isTrue();
        assertThat(verifier.isGoogleAuthoritative(claims("KHU.AC.KR", true, "A@khu.ac.kr"))).isTrue();
    }

    @Test
    void googleIsNotAuthoritativeForOtherAddresses() {
        // A Google account made with an outside mailbox: email_verified, but no hd.
        assertThat(verifier.isGoogleAuthoritative(claims(null, true, "a@naver.com"))).isFalse();
        assertThat(verifier.isGoogleAuthoritative(claims(null, true, "a@khu.ac.kr"))).isFalse();
        assertThat(verifier.isGoogleAuthoritative(claims("khu.ac.kr", true, "x@khu.ac.kr.evil.com"))).isFalse();
        assertThat(verifier.isGoogleAuthoritative(claims("evil.com", true, "a@khu.ac.kr"))).isFalse();
        assertThat(verifier.isGoogleAuthoritative(claims(null, true, "x@gmail.com.evil.com"))).isFalse();
        assertThat(verifier.isGoogleAuthoritative(claims(null, false, "a@gmail.com"))).isFalse();
        assertThat(verifier.isGoogleAuthoritative(claims(null, true, "gmail.com"))).isFalse();
        assertThat(verifier.isGoogleAuthoritative(claims(null, true, "a@"))).isFalse();
    }
}
