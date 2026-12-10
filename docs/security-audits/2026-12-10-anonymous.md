# 보안 점검 2026-12-10 — 완전 익명 게스트 (D-68, 명세 18)

범위: PR #122~#124에서 바뀐 인증·게스트·관리자·마이그레이션 코드. 나머지 SEC 항목은 2026-10-24 감사 이후 이 변경으로 달라지지 않았다.

| 규칙 | 결과 | 증거 |
|---|---|---|
| SEC-01 | 통과 | 새 쿼리는 전부 `?` 바인딩(`JdbcPostStore`, `GuestPauseController`), V13은 고정 SQL |
| SEC-02 | 통과 | 게스트 id는 서버가 만들고 세션(`SessionUser`)에만 둠. `POST /api/guest`는 본문에 Turnstile 토큰만 받음 |
| SEC-03 | 통과 | `/api/guest`도 CSRF 필터 대상(permitAll은 인증만 면제). 세션 고정 방지 `changeSessionId` (GuestIT) |
| SEC-04 | 통과 | 관리자 아닌 Google 계정은 `ADMIN_ONLY`로 거부(LoginFlowIT.otherVerifiedGoogleAccountsAreRefused, AdminEmailLoginIT) |
| SEC-07 | 통과 | 게스트도 같은 세션 인증으로 STOMP 연결, ChannelInterceptor 변경 없음 |
| SEC-08/09 | 통과 | nginx `guest` 10r/m burst 40, GuestGate 분당 전체 상한, 토큰 2048자 상한(TurnstileVerifierTest) |
| SEC-13 | 통과 | 로그는 사용자 id와 통과 여부만. Turnstile 토큰·비밀 키·이메일 로그 없음. V13이 일반 계정 이메일·google_sub 삭제 |
| SEC-14 | 통과 | 게스트 일시 중지·재개를 `moderation_action`(PAUSE_GUESTS/RESUME_GUESTS)에 기록 (GuestPauseIT) |
| SEC-15 | 통과 | Turnstile 호출 타임아웃, 실패 시 UNAVAILABLE(503), 게시 경로는 그대로 차단 여부 확인 |
| SEC-18 | 통과(조건부) | 운영 `.env`에 Turnstile 키가 있음(2026-12-10 현 확인, 위젯 표시 확인). 키가 없으면 검사 없이 통과하므로 키를 지우지 말 것 |

알려진 한계: 쿠키를 지우면 새 게스트가 되어 개인 차단을 피할 수 있다(D-68 영향에 기록). 대응은 검사 실패 상한(UncheckedBurst), 관리자 삭제, 게스트 일시 중지.
