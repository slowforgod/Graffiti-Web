package kr.ac.khu.graffiti.common.error;

import org.springframework.http.HttpStatus;

/** Error codes from docs/API.md §0. The message is shown to users, so it is Korean. */
public enum ErrorCode {
    UNAUTHENTICATED(HttpStatus.UNAUTHORIZED, "로그인이 필요해요."),
    CONSENT_REQUIRED(HttpStatus.FORBIDDEN, "개인정보 수집·이용 동의가 필요해요."),
    FORBIDDEN(HttpStatus.FORBIDDEN, "권한이 없어요."),
    BANNED(HttpStatus.FORBIDDEN, "이용이 제한된 계정이에요."),
    CSRF_INVALID(HttpStatus.FORBIDDEN, "요청이 만료됐어요. 페이지를 새로고침해 주세요."),
    EMAIL_NOT_VERIFIED(HttpStatus.FORBIDDEN, "이메일 인증을 마친 구글 계정으로만 로그인할 수 있어요."),
    ADMIN_ONLY(HttpStatus.FORBIDDEN, "관리자 계정만 로그인할 수 있어요."),
    NOT_FOUND(HttpStatus.NOT_FOUND, "찾을 수 없어요."),
    PAGE_ENDED(HttpStatus.CONFLICT, "이 페이지는 이미 넘어갔어요."),
    STATE_CONFLICT(HttpStatus.CONFLICT, "이미 다른 처리가 끝났어요. 목록을 새로고침해 주세요."),
    VALIDATION_FAILED(HttpStatus.BAD_REQUEST, "입력값이 올바르지 않아요."),
    PAYLOAD_TOO_LARGE(HttpStatus.PAYLOAD_TOO_LARGE, "낙서가 너무 커요."),
    MODERATION_REJECTED(HttpStatus.UNPROCESSABLE_ENTITY, "부적절한 내용이 감지되어 게시할 수 없어요."),
    COOLDOWN(HttpStatus.TOO_MANY_REQUESTS, "아직 다음 낙서를 게시할 수 없어요."),
    RATE_LIMITED(HttpStatus.TOO_MANY_REQUESTS, "요청이 너무 많아요. 잠시 후 다시 시도해 주세요."),
    TURNSTILE_FAILED(HttpStatus.FORBIDDEN, "확인에 실패했어요. 다시 시도해 주세요."),
    TURNSTILE_UNAVAILABLE(HttpStatus.SERVICE_UNAVAILABLE, "지금은 시작할 수 없어요. 잠시 후 다시 시도해 주세요."),
    GUEST_PAUSED(HttpStatus.SERVICE_UNAVAILABLE, "지금은 새로 시작할 수 없어요. 잠시 후 다시 시도해 주세요."),
    // Christmas wish tree (docs/christmas/API.md §1).
    WISH_NOT_OPEN(HttpStatus.FORBIDDEN, "아직 소원을 걸 수 없어요."),
    WISH_CLOSED(HttpStatus.FORBIDDEN, "소원 걸기가 마감됐어요."),
    WISH_LIMIT_REACHED(HttpStatus.CONFLICT, "더 이상 소원을 걸 수 없어요."),
    WISH_HIDDEN(HttpStatus.CONFLICT, "관리자가 숨긴 소원은 고치거나 지울 수 없어요."),
    WISH_BUSY(HttpStatus.TOO_MANY_REQUESTS, "지금 소원이 많이 몰렸어요. 잠시 후 다시 걸어주세요"),
    WISH_KEYWORDS_LOCKED(HttpStatus.FORBIDDEN, "소원을 걸면 모두의 소원 키워드를 볼 수 있어요"),
    WISH_KEYWORDS_INVALID(HttpStatus.BAD_REQUEST, "키워드 결과 파일 형식이 올바르지 않아요."),
    INTERNAL(HttpStatus.INTERNAL_SERVER_ERROR, "일시적인 오류가 발생했어요.");

    private final HttpStatus status;
    private final String defaultMessage;

    ErrorCode(HttpStatus status, String defaultMessage) {
        this.status = status;
        this.defaultMessage = defaultMessage;
    }

    public HttpStatus status() {
        return status;
    }

    public String defaultMessage() {
        return defaultMessage;
    }
}
