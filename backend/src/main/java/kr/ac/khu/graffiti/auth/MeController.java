package kr.ac.khu.graffiti.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import kr.ac.khu.graffiti.common.error.ApiException;
import kr.ac.khu.graffiti.common.error.ErrorCode;
import kr.ac.khu.graffiti.config.GraffitiProperties;
import kr.ac.khu.graffiti.doodle.WithdrawalService;
import kr.ac.khu.graffiti.user.Role;
import kr.ac.khu.graffiti.user.User;
import kr.ac.khu.graffiti.user.UserAccountService;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.session.Session;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** docs/API.md §1. The response never carries the email (SEC-13). */
@RestController
class MeController {

    private final UserAccountService accounts;
    private final WithdrawalService withdrawals;
    private final FindByIndexNameSessionRepository<? extends Session> sessions;
    private final Clock clock;
    private final Duration postCooldown;
    private final TurnstileVerifier turnstile;
    private final GuestGate gate;
    private final MeResponse anonymous;
    private final SecurityContextRepository contexts = new HttpSessionSecurityContextRepository();

    private final SecurityContextLogoutHandler logout = new SecurityContextLogoutHandler();

    MeController(UserAccountService accounts, WithdrawalService withdrawals,
            FindByIndexNameSessionRepository<? extends Session> sessions, Clock clock, GraffitiProperties props,
            TurnstileVerifier turnstile, GuestGate gate) {
        this.accounts = accounts;
        this.withdrawals = withdrawals;
        this.sessions = sessions;
        this.clock = clock;
        this.postCooldown = props.postCooldown();
        this.turnstile = turnstile;
        this.gate = gate;
        String siteKey = props.guest().turnstile().siteKey();
        this.anonymous = new Anonymous(false, siteKey == null || siteKey.isBlank() ? null : siteKey);
    }

    @GetMapping("/api/me")
    MeResponse me(@AuthenticationPrincipal SessionUser principal) {
        if (principal == null) {
            return anonymous;
        }
        return accounts.find(principal.userId()).map(this::toResponse).orElse(anonymous);
    }

    /**
     * Becomes a guest (D-68, 18-anonymous §5.1): a signed-in session gets itself back; otherwise the admin pause,
     * the Turnstile token and the per-minute cap decide, then a new guest row is stored in a new session id.
     */
    @PostMapping("/api/guest")
    MeResponse guest(@AuthenticationPrincipal SessionUser principal, @RequestBody(required = false) GuestRequest body,
            HttpServletRequest request, HttpServletResponse response) {
        if (principal != null) {
            var existing = accounts.find(principal.userId());
            if (existing.isPresent()) {
                return toResponse(existing.get());
            }
        }
        if (gate.isPaused()) {
            throw new ApiException(ErrorCode.GUEST_PAUSED);
        }
        switch (turnstile.verify(body == null ? null : body.turnstileToken())) {
            case FAILED -> throw new ApiException(ErrorCode.TURNSTILE_FAILED);
            case UNAVAILABLE -> throw new ApiException(ErrorCode.TURNSTILE_UNAVAILABLE);
            case PASSED -> { }
        }
        if (!gate.tryAcquire()) {
            throw new ApiException(ErrorCode.RATE_LIMITED);
        }
        User user = accounts.createGuest();
        if (request.getSession(false) != null) {
            request.changeSessionId();
        }
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
                new SessionUser(user.getId()), null, List.of(new SimpleGrantedAuthority("ROLE_USER"))));
        SecurityContextHolder.setContext(context);
        contexts.saveContext(context, request, response);
        return toResponse(user);
    }

    @PostMapping("/api/me/consent")
    MeResponse consent(@CurrentUser(Access.SIGNED_IN) AuthUser user) {
        return toResponse(accounts.consent(user.id()));
    }

    @PostMapping("/api/auth/logout")
    ResponseEntity<Void> logout(@CurrentUser(Access.SIGNED_IN) AuthUser user, HttpServletRequest request,
            HttpServletResponse response) {
        logout.logout(request, response, SecurityContextHolder.getContext().getAuthentication());
        LogoutMark.set(response);
        return ResponseEntity.noContent().build();
    }

    /**
     * Withdrawal (D-63): deletes the account and everything of it, then ends this session and the user's other
     * sessions. Banned and unconsented users may withdraw too.
     */
    @DeleteMapping("/api/me")
    ResponseEntity<Void> withdraw(@CurrentUser(Access.SIGNED_IN) AuthUser user, HttpServletRequest request,
            HttpServletResponse response) {
        withdrawals.withdraw(user.id());
        logout.logout(request, response, SecurityContextHolder.getContext().getAuthentication());
        sessions.findByPrincipalName(Long.toString(user.id())).keySet().forEach(sessions::deleteById);
        LogoutMark.set(response);
        return ResponseEntity.noContent().build();
    }

    private MeResponse toResponse(User user) {
        return new SignedIn(true, Long.toString(user.getId()), user.getNickname(), user.getCursorColor(),
                user.getRole(), !user.hasConsented(), user.isBanned(), cooldownEndsAt(user), user.isGuest());
    }

    private Instant cooldownEndsAt(User user) {
        if (user.getLastPostedAt() == null) {
            return null;
        }
        Instant ends = user.getLastPostedAt().plus(postCooldown);
        return ends.isAfter(clock.instant()) ? ends : null;
    }

    sealed interface MeResponse permits Anonymous, SignedIn {
    }

    /** {@code turnstileSiteKey} is null when no check is configured: the page then shows no widget. */
    record Anonymous(boolean authenticated, String turnstileSiteKey) implements MeResponse {
    }

    record GuestRequest(String turnstileToken) {
    }

    /** {@code cooldownEndsAt} is null when the user may post now. */
    record SignedIn(boolean authenticated, String id, String nickname, String cursorColor, Role role,
            boolean consentRequired, boolean banned, Instant cooldownEndsAt, boolean guest) implements MeResponse {
    }
}
