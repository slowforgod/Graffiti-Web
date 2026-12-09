package kr.ac.khu.graffiti.auth;

import java.util.Locale;
import java.util.Map;

/**
 * SEC-04 (D-61): any Google account may log in once Google says its email is verified
 * ({@code email_verified == true}) and the token carries an email.
 *
 * <p>Admin rights (D-23, D-61) also need an address Google is authoritative for, per Google's ID token
 * guidance: a Gmail address, or a Google Workspace address whose {@code hd} claim equals the email's domain.
 * For any other address {@code email_verified} only says Google checked the mailbox once, and the mailbox
 * may have changed hands since, so such an account logs in as a plain user even if its email is listed.
 */
public final class GoogleAccountVerifier {

    private static final String GMAIL = "gmail.com";

    /** A verified Google account with an email. */
    public boolean isAllowed(Map<String, Object> idTokenClaims) {
        return Boolean.TRUE.equals(idTokenClaims.get("email_verified"))
                && idTokenClaims.get("email") instanceof String e && !e.isBlank();
    }

    /** An allowed account whose email Google owns: Gmail, or Workspace with a matching {@code hd}. */
    public boolean isGoogleAuthoritative(Map<String, Object> idTokenClaims) {
        if (!isAllowed(idTokenClaims)) {
            return false;
        }
        String email = ((String) idTokenClaims.get("email")).trim().toLowerCase(Locale.ROOT);
        int at = email.lastIndexOf('@');
        if (at <= 0 || at == email.length() - 1) {
            return false;
        }
        String domain = email.substring(at + 1);
        return domain.equals(GMAIL)
                || idTokenClaims.get("hd") instanceof String hd && hd.toLowerCase(Locale.ROOT).equals(domain);
    }
}
