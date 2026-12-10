package kr.ac.khu.graffiti.auth;

import java.util.List;
import kr.ac.khu.graffiti.user.User;
import kr.ac.khu.graffiti.user.UserAccountService;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.client.oidc.userinfo.OidcUserRequest;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserService;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.stereotype.Component;

/**
 * Turns a Google ID token (already validated by Spring Security: signature, issuer, audience, expiry,
 * nonce) into our account. Uses ID token claims only, so no call to the userinfo endpoint is made. Only admins
 * log in with Google (D-68); any other verified account is refused with {@link #ADMIN_ONLY}.
 */
@Component
public class KhuOidcUserService implements OAuth2UserService<OidcUserRequest, OidcUser> {

    static final String EMAIL_NOT_VERIFIED = "email_not_verified";
    static final String ADMIN_ONLY = "admin_only";

    private final GoogleAccountVerifier verifier = new GoogleAccountVerifier();
    private final UserAccountService accounts;

    public KhuOidcUserService(UserAccountService accounts) {
        this.accounts = accounts;
    }

    @Override
    public OidcUser loadUser(OidcUserRequest request) {
        OidcIdToken idToken = request.getIdToken();
        if (!verifier.isAllowed(idToken.getClaims())) {
            throw new OAuth2AuthenticationException(new OAuth2Error(EMAIL_NOT_VERIFIED));
        }
        boolean owned = verifier.isGoogleAuthoritative(idToken.getClaims());
        // Everyone else draws as a guest without logging in (D-68); no account is made for them here.
        if (!accounts.isAdmin(idToken.getEmail(), owned)) {
            throw new OAuth2AuthenticationException(new OAuth2Error(ADMIN_ONLY));
        }
        User user = accounts.loginOrRegister(idToken.getSubject(), idToken.getEmail(), owned);
        return new RegisteredOidcUser(
                List.of(new SimpleGrantedAuthority("ROLE_" + user.getRole().name())), idToken, user.getId());
    }
}
