package kr.ac.khu.graffiti.feedback;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import kr.ac.khu.graffiti.auth.Access;
import kr.ac.khu.graffiti.auth.AuthUser;
import kr.ac.khu.graffiti.auth.CurrentUser;
import kr.ac.khu.graffiti.auth.SessionUser;
import kr.ac.khu.graffiti.common.error.ApiException;
import kr.ac.khu.graffiti.common.error.ErrorCode;
import kr.ac.khu.graffiti.config.GraffitiProperties;
import kr.ac.khu.graffiti.realtime.SendRateLimiter;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * "피드백 to 기획자" (API.md §5 and §4a, 17-feedback, D-66). Anyone may answer, signed in or not, because the survey
 * asks visitors who do not doodle (and often never log in) why. Nothing about the sender is stored but whether
 * they were signed in. Still needs the CSRF token (SEC-03). Answers are capped per signed-in user and, for
 * everyone signed out together, per second (SEC-08); the words are capped in length (SEC-09).
 */
@RestController
class FeedbackController {

    /** The key all signed-out senders share in the limiter; user ids start at 1. */
    private static final long SIGNED_OUT = 0L;

    record FeedbackRequest(String question, List<String> choices, String other) {
    }

    record Saved(String id) {
    }

    record Item(String id, String question, List<String> choices, String other, boolean signedIn,
            Instant createdAt) {
    }

    record FeedbackPage(List<Item> items, int page, int size, long total, Map<String, Map<String, Long>> counts) {
    }

    private final FeedbackStore store;
    private final SendRateLimiter limiter;
    private final Clock clock;
    private final int otherMaxLength;
    private final int maxSize;

    FeedbackController(FeedbackStore store, GraffitiProperties props, Clock clock) {
        this.store = store;
        this.limiter = new SendRateLimiter(props.feedback().requestsPerSecond(), clock);
        this.clock = clock;
        this.otherMaxLength = props.feedback().otherMaxLength();
        this.maxSize = props.query().adminPageSizeMax();
    }

    @PostMapping("/api/feedback")
    @ResponseStatus(HttpStatus.CREATED)
    Saved send(@RequestBody(required = false) FeedbackRequest body) {
        if (body == null) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, Map.of("field", "body", "reason", "required"));
        }
        FeedbackCatalog.Answer answer = FeedbackCatalog.check(body.question(), body.choices(), body.other(),
                otherMaxLength);
        Long userId = sessionUserId();
        if (!limiter.tryAcquire(userId == null ? SIGNED_OUT : userId)) {
            throw new ApiException(ErrorCode.RATE_LIMITED);
        }
        return new Saved(Long.toString(store.save(answer, userId != null, clock.instant())));
    }

    /** {@code GET /api/admin/feedback}: every answer, newest first, and how often each choice was ticked. */
    @GetMapping("/api/admin/feedback")
    FeedbackPage list(@CurrentUser(Access.ADMIN) AuthUser admin, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        if (page < 0) {
            throw invalid("page");
        }
        if (size < 1 || size > maxSize) {
            throw invalid("size");
        }
        List<Item> items = store.list(page, size).stream()
                .map(r -> new Item(Long.toString(r.id()), r.question(), r.choices(), r.other(), r.signedIn(),
                        r.createdAt()))
                .toList();
        return new FeedbackPage(items, page, size, store.count(), store.counts());
    }

    private static Long sessionUserId() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof SessionUser user) {
            return user.userId();
        }
        return null;
    }

    private static ApiException invalid(String field) {
        return new ApiException(ErrorCode.VALIDATION_FAILED, Map.of("field", field, "reason", "not_allowed"));
    }
}
