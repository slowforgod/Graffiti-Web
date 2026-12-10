# 18-anonymous: 로그인 없이 낙서하기 (완전 익명), Google 로그인은 관리자 전용

- **상태**: MERGED (PR #121~#124, 2026-12-10 배포)
- **승인자**: 현 (2026-12-10 "완전 익명" 선택, 세부 결정은 Claude가 정하고 §11에 적음) / 승인일: 2026-12-10 (기존 계정 변환도 현 확인, 2026-12-10)
- **브랜치**: `feat/18-anonymous-*` (PR 여러 개, §12)
- **선행 명세**: 01, 08, 14, 15, 17 (모두 MERGED 이상)

## 1. 왜 (Why)
처음 온 사람이 로그인 단계에서 떠난다(17 설문의 동기와 같음). 현이 로그인을 없애고 완전 익명으로 가기로 했다(2026-12-10). 누구나 로그인 없이 그리고, 게시하고, 좋아요를 누른다. Google 로그인은 관리자만 쓴다. 대신 계정이라는 신원이 사라지므로 도배·차단 우회·AI 검사 우회를 다른 장치로 막아야 한다.

## 2. 근거 문서
| 종류 | ID | 이 명세와의 관계 (한 줄) |
|---|---|---|
| 결정 | D-68 (새) | 이 명세의 결정. D-21·D-61·D-63·D-64·D-65의 일반 사용자 부분을 바꿈 |
| 결정 | D-12 | 쿨다운은 게스트 행 단위로 그대로. 기본값 0 → 1분 (§11-6) |
| 결정 | D-42 (PROPOSED) | 검사 실패 시 UNCHECKED 게시는 유지하되 상한(회로 차단)을 더함 (§5.4) |
| 결정 | D-22, D-23 | 닉네임·커서 색은 게스트에도 그대로 생성. 관리자는 Google 로그인 그대로 |
| 결정 | D-49, D-57, D-13 | 좋아요·고치기·지우기는 게스트 행 기준으로 그대로 동작 |
| 결정 | D-66 | 피드백은 이미 비로그인 허용. 바뀌지 않음 |
| 불변 조건 | INV-01, INV-08 | 게스트 만들기는 페이지 상태가 아니므로 큐 밖. 쿨다운은 큐 안 그대로 |
| 불변 조건 | INV-05 | 회로 차단이 UNCHECKED를 HELD로 바꿈 → 게시 조건은 그대로 |
| 불변 조건 | INV-07 | "내 기록 지우기"는 탈퇴 경로(D-63)를 그대로 씀 |
| 보안 | SEC-02, SEC-07 | 작성자는 계속 세션에서만. 게스트도 `SessionUser`라 REST·STOMP 검사 그대로 |
| 보안 | SEC-03 | 게스트 세션 쿠키도 `HttpOnly`·`Secure`·`SameSite=Lax`, `POST /api/guest`도 CSRF |
| 보안 | SEC-04 | 일반 사용자 Google 로그인 없앰, 관리자 조건 그대로 |
| 보안 | SEC-08, SEC-09 | 게스트 만들기 전체 상한 + nginx IP 제한 + Turnstile |
| 보안 | SEC-13 | 수집 항목에서 이메일 빠짐, 세션 쿠키·Cloudflare 확인을 처리방침에 |
| 보안 | SEC-15 | 차단은 게스트 행에 그대로, 매 ✓·SEND 확인 |
| API | `API.md` §0·§1·§4·§6 | `POST /api/guest` 추가, `/api/me` 응답에 `guest`, 로그인 링크는 `/admin`만 |
| DB | `DB.md` §2 | `users.google_sub`·`email` NULL 허용, `users.kind` 추가 (V11) |

## 3. 범위
**포함**
- 게스트 신원: 첫 "쓰기"(도구 고르기, 좋아요) 때 안내 창 + Turnstile → `POST /api/guest` → `users`에 게스트 행 + 세션 로그인
- Google 로그인은 `ADMIN_EMAILS` 관리자만, 로그인 버튼은 `/admin` 화면에만
- 남용 방지: Turnstile(게스트 만들기 때), 게스트 만들기 전체 분당 상한, nginx IP 제한, 쿨다운 기본 1분, UNCHECKED 회로 차단, 관리자의 "새 게스트 일시 중지"
- 화면: 로그인 링크·동의 화면 없앰, 프로필 메뉴 = 내 낙서 / 이 기기 기록 모두 지우기, STOMP 다시 연결
- 기존 일반 Google 계정을 게스트로 바꾸는 마이그레이션(이메일·`sub` 삭제, §11-8)
- 문서: D-68, SEC-04·08·13·15, API, DB, ARCHITECTURE, `/privacy.html`

**제외 (NOT in scope)**
- 기기 간 이어 쓰기(같은 사람이 폰·PC에서 같은 "내 낙서"): 계정이 없으면 불가능. 필요해지면 "로그인 선택"(B안)으로 다시 검토 → TODOS
- IP 저장·IP 차단: IP를 저장하지 않는 D-65 원칙과 강의실 NAT 문제. nginx 메모리 제한만 씀
- 브라우저 지문(fingerprint): 개인정보 부담과 우회 쉬움
- 게스트 세션 내보내기/복구 코드: 요청 없음 → TODOS

## 4. 현재 상태 (검증된 사실, main 0158a21)
- 세션에는 `SessionUser(userId)`만 있다 (`auth/SessionUser.java`). 권한은 매 요청 DB에서 읽는다 (`auth/CurrentUserArgumentResolver.java`, `auth/AccessCheck.java`)
- 세션은 Spring Session JDBC, `graffiti.auth.session-timeout` 30일, 쿠키 max-age도 30일 (`application.yml` 37~44, 154)
- `users.google_sub`·`email`은 NOT NULL + UNIQUE (`V1__users.sql`). `doodle.author_id`는 `users(id)` NOT NULL FK (`V4__doodle.sql`)
- 로그인 성공 시 `LoginSuccessHandler`가 `SessionUser`로 바꿔 저장. 가입은 `UserAccountService.loginOrRegister`
- `SecurityConfig`: `GET /api/me`, `GET /api/pages/**`, `POST /api/feedback`만 비로그인 허용, 나머지 `/api/**`는 `authenticated()`
- STOMP: SEND는 `ConnectionState.userId(stomp.getUser())` 필요, 없으면 UNAUTHENTICATED (`realtime/RealtimeInterceptor.java`). 프론트는 연결을 한 번만 만든다 (`CanvasScreen.tsx` `useState(() => createConnection())`)
- 탈퇴 `DELETE /api/me` → `WithdrawalService` (`auth/MeController.java`)
- 관리자 목록은 작성자 `email`을 보낸다 (`admin/AdminDoodleQuery.java`)
- CSP는 `default-src 'self'`, 외부 스크립트·frame 없음 (`deploy/nginx/locations.conf` 8줄)
- 쿨다운 기본 `POST_COOLDOWN:0s` (`application.yml` 111)

## 5. 설계

### 5.1 게스트 만들기
```
[브라우저] 도구를 고르거나 ❤️ 누름 (me.authenticated == false)
   └→ 안내 창: "그린 낙서는 모두에게 보여요. 부적절하면 지워질 수 있어요. 기록은 이 브라우저에만 남아요."
        + Turnstile 위젯 + [시작하기] + 처리방침 링크
   └→ POST /api/guest { "turnstileToken": "..." }   (CSRF 필요, 큐 밖)
        1. 이미 세션 사용자면 200 그대로(멱등)
        2. 관리자가 새 게스트를 멈췄으면 503 GUEST_PAUSED
        3. Turnstile siteverify (3s 타임아웃, 성공 + hostname == APP_ORIGIN 호스트)
           실패 403 TURNSTILE_FAILED / Cloudflare 오류·타임아웃 503 TURNSTILE_UNAVAILABLE
        4. 전체 분당 상한 초과면 429 RATE_LIMITED
           (Turnstile 뒤에 세야 가짜 토큰으로 자리를 다 써서 진짜 사람을 막는 일이 없다)
        5. users INSERT (kind=GUEST, google_sub/email NULL, 닉네임·커서색 생성, privacy_consented_at = now)
        6. 세션 ID 바꾸고(session fixation 방지) SessionUser(id) 저장
   └→ 200 /api/me 와 같은 모양 → 프론트는 STOMP를 끊고 다시 연결(새 principal) → 고른 도구 그대로
```
- 시작하기를 누른 것이 안내 동의다(`privacy_consented_at`). `CONSENT_REQUIRED`·동의 화면은 게스트에게 나오지 않는다(관리자 첫 로그인에도 같은 안내를 씀)
- `TURNSTILE_SECRET_KEY`가 비어 있으면 3단계를 건너뛴다(로컬·테스트, 스텁과 같은 규칙). 배포 점검이 비어 있음을 경고한다

### 5.2 Google 로그인은 관리자만
- `KhuOidcUserService`가 `GoogleAccountVerifier` 뒤에 관리자 조건(D-61)을 본다. 관리자가 아니면 계정을 만들지 않고 `/admin?loginError=ADMIN_ONLY`("관리자 계정만 로그인할 수 있어요.")
- 관리자가 로그인하면 그 브라우저의 게스트 세션은 끝난다(게스트 낙서는 그 행에 남지만 이 브라우저에서 다시 고를 수 없음). 관리자 화면 로그인 버튼 옆에 한 줄로 알린다
- 관리자는 로그아웃 그대로. 게스트에게는 로그아웃이 없다(누르면 기록을 잃으므로)

### 5.3 프로필 메뉴와 내 기록 지우기
- 게스트 행이 있으면 오른쪽 위 프로필 메뉴 = **내 낙서**(그대로) / **이 기기 기록 모두 지우기**
- 지우기 = `DELETE /api/me`(D-63 경로 그대로): 게스트 행·모든 낙서·좋아요를 지우고 세션을 끝낸다. 확인 창 문구 "이 브라우저에서 그린 낙서와 좋아요를 모두 지울까요?"
- 게스트 행이 없으면 프로필 버튼을 숨긴다
- V13 변환 때 한 번도 동의하지 않은 계정은 세션을 끝내고, 아무것도 가리키지 않으면 행도 지운다(동의 전에는 게시·좋아요를 못 했으므로 대개 지워짐). 관리자가 조치한 기록이 있으면 게스트로 남긴다

### 5.4 남용 방지
| 장치 | 무엇을 막나 | 설정 키 (`GraffitiProperties`, INV-10) |
|---|---|---|
| Turnstile (게스트 만들기 때만) | 스크립트로 게스트를 대량 생성 | `graffiti.guest.turnstile.{site-key, secret-key, timeout: 3s}` |
| 게스트 만들기 전체 상한 | Turnstile을 뚫어도 생성 속도 제한 | `graffiti.guest.creations-per-minute: 60` |
| nginx `/api/guest` IP 제한 | 한 곳에서 몰아치기 (강의실 고려해 넉넉히) | `limit_req zone=guest rate=10r/m burst=40` |
| 쿨다운 기본 1분 (D-12 값만) | 한 게스트의 도배, AI 비용 | `POST_COOLDOWN` 기본 `1m` |
| UNCHECKED 회로 차단 | AI 한도를 다 쓰게 해 검사 없이 올리기 (D-42 악용) | `graffiti.moderation.unchecked-burst.{window: 10m, max: 20}` |
| 새 게스트 일시 중지 (관리자) | 공격 중 긴급 차단 | 메모리 스위치, 재시작하면 꺼짐. `PUT /api/admin/guests/pause`, 바뀔 때 `moderation_action` (V12) |
| 차단 (기존) | 한 게스트 | `users.banned_at` 그대로 |

- **UNCHECKED 회로 차단**: 게시 결과가 UNCHECKED가 될 때, 최근 `window` 동안 UNCHECKED로 게시된 낙서가 `max`개 이상이면 그 낙서는 HELD로 둔다(관리자가 보고 게시). 세는 일은 검사가 끝난 뒤 큐 밖에서 메모리 카운터로(`UncheckedBurst`, INV-02: DB 조회 없음, 재시작하면 0). 관리자의 복구(restore)는 검사를 거치지 않으므로 세지 않는다. 표시는 `moderation_detail.heldAsBurst`. D-42 평소 동작은 그대로이고 상한만 더한다
- 차단된 게스트는 쿠키를 지우고 새 게스트가 될 수 있다. Turnstile·전체 상한·쿨다운이 그 속도를 늦추는 것이 전부다(§6, 알려진 한계)

### 5.5 데이터와 마이그레이션 (V11)
- `users.google_sub`, `users.email` NULL 허용(UNIQUE는 그대로, NULL 여러 개 허용). `users.kind ENUM('GUEST','GOOGLE') NOT NULL DEFAULT 'GOOGLE'`
- **기존 일반 Google 계정**(role=USER): `kind=GUEST`, `google_sub=NULL`, `email=NULL`로 바꾼다. 낙서·좋아요·닉네임은 그대로이고, 지금 로그인된 세션은 같은 행을 가리키므로 30일 동안 게스트로 계속 쓴다. 차단된 계정은 `banned_at` 그대로. `banned_account`는 관리자 계정용으로만 남는다
- 관리자 목록의 `author.email`은 게스트면 `null`, 화면에는 "게스트"

### 5.6 변경 파일 (예정)
| 파일 | 역할 |
|---|---|
| `db/migration/V11__guest_users.sql` | 컬럼 NULL 허용, `kind`, 기존 일반 계정 변환 |
| `user/User.java`, `user/UserAccountService.java` | `createGuest()`, 관리자만 로그인 |
| `auth/GuestController.java` (새) | `POST /api/guest` |
| `auth/TurnstileVerifier.java` (새) | siteverify 호출(3s), 키 없으면 통과 |
| `auth/GuestGate.java` (새) | 분당 상한 + 일시 중지 스위치 |
| `auth/KhuOidcUserService.java`, `LoginFailureHandler.java` | 관리자 아니면 `ADMIN_ONLY` |
| `auth/MeController.java` | 응답에 `guest` |
| `config/SecurityConfig.java` | `POST /api/guest` permitAll |
| `moderation/` 또는 `doodle/PublishService.java` | UNCHECKED 회로 차단 |
| `admin/` | 일시 중지 API, 목록 email null |
| `frontend/src/auth/*`, `App.tsx`, `CanvasScreen.tsx`, `realtime/connection.ts` | 안내 창·Turnstile, 로그인 링크·동의 화면 제거, 다시 연결 |
| `frontend/public/privacy.html` | 수집 항목·Cloudflare |
| `deploy/nginx/*.conf`, `README.md`, `deploy/README.md` | CSP(`challenges.cloudflare.com` script·frame), `guest` 제한, 키 목록 |

Search Before Building: Turnstile 서버 검증은 Cloudflare 문서의 `POST https://challenges.cloudflare.com/turnstile/v0/siteverify`(secret, response; 토큰은 300초·한 번만 유효, 응답 `success`·`hostname`). 세션 ID 바꾸기는 Servlet `HttpServletRequest.changeSessionId()`. 고정 창 제한은 기존 `SendRateLimiter`를 쓴다.

## 6. 실패 모드
| 경로 | 실패 상황 | 처리 (사용자에게 보이는 결과) | 테스트 |
|---|---|---|---|
| 게스트 만들기 | Turnstile 토큰 재사용·만료 | 403 `TURNSTILE_FAILED`, 위젯 다시 | 통합(가짜 siteverify) |
| 게스트 만들기 | Cloudflare 타임아웃 | 503, "잠시 후 다시 시도해 주세요", 보기는 계속 됨 | 통합 |
| 게스트 만들기 | 더블클릭으로 두 번 | 두 번째는 이미 세션 사용자라 같은 행 200 | 통합 |
| 게스트 만들기 | 분당 상한 초과 | 429, "사람이 많아요. 잠시 후 다시" | 단위 |
| STOMP | 게스트 만든 뒤 예전 연결로 SEND | 프론트가 다시 연결. 예전 연결 SEND는 UNAUTHENTICATED → 프론트 재연결 후 재시도 | 프론트 테스트 + 통합 |
| 세션 만료(30일 무활동) | 내 낙서를 다시 못 고름 | 낙서는 남음, 새 게스트가 됨. 안내 창 문구에 미리 알림 | QA |
| 쿠키 지움·시크릿 창 | 차단·쿨다운 우회 | 알려진 한계. Turnstile·전체 상한·쿨다운·회로 차단이 속도 제한 | 문서 |
| 검사 | AI 429·타임아웃이 몰림 | `max`개까지 UNCHECKED 게시, 그 뒤 HELD("검토 후 게시돼요") | 단위 + 통합 |
| 관리자 로그인 | 관리자 아닌 Google 계정 | `/admin?loginError=ADMIN_ONLY`, 계정 안 만듦 | 통합 |
| 마이그레이션 | 기존 사용자 세션 | 같은 행이 게스트로 계속 동작 | Flyway 통합 |

critical gap: 0

## 7. 수용 기준
- [ ] AC-1: Given 세션 없음, When 도구를 고르면, Then 안내 창이 뜨고 시작하기 후 `POST /api/guest` 200, 그 뒤 그리기·게시가 된다
- [ ] AC-2: Given 게스트, When 게시·좋아요·내 낙서·고치기·지우기, Then 로그인 사용자 때와 같이 동작한다
- [ ] AC-3: Given 게스트, When "이 기기 기록 모두 지우기", Then 행·낙서·좋아요가 DB에서 지워지고 다음 쓰기에 다시 안내 창
- [ ] AC-4: Given Turnstile 실패 응답, Then 403이고 `users` 행이 생기지 않는다
- [ ] AC-5: Given 분당 상한 도달, Then 다음 `POST /api/guest`는 429
- [ ] AC-6: Given 최근 10분 UNCHECKED 20개, When 또 검사 실패, Then HELD로 남고 캔버스에 안 나온다
- [ ] AC-7: Given `ADMIN_EMAILS`에 없는 Google 계정, When 로그인, Then 계정이 생기지 않고 `ADMIN_ONLY`
- [ ] AC-8: Given V10 DB의 일반 사용자, When V11, Then `email`·`google_sub`가 NULL, `kind=GUEST`, 낙서·좋아요 그대로
- [ ] 보안: CSRF 없는 `POST /api/guest` 403(SEC-03) / 차단된 게스트의 ✓·SEND 403 BANNED(SEC-15) / 본문의 `authorId` 무시(SEC-02) / 공개 응답에 작성자 없음(SEC-13) / 로그에 Turnstile 토큰 없음(SEC-13)

## 8. 테스트 계획
| 층 | 대상 | 파일 (예정) |
|---|---|---|
| 단위 | `GuestGate`(상한·일시 중지), 회로 차단 카운터, `TurnstileVerifier` 응답 해석 | `GuestGateTest`, `UncheckedBurstTest`, `TurnstileVerifierTest` |
| 통합 | `POST /api/guest` 전 흐름(가짜 siteverify 서버), 게스트 게시·좋아요·지우기, 관리자만 로그인, V11 변환 | `GuestIT`, `AdminOnlyLoginIT`, `GuestMigrationIT` |
| 프론트 | 안내 창, 다시 연결, 메뉴 항목 | `GuestStart.test.tsx`, `connection.test.ts` |
| QA | 두 브라우저(게스트 둘) 실시간 초안, 쿠키 지운 뒤 새 게스트, 휴대폰 Turnstile | 스테이징 |

## 9. 구현 에이전트 규칙
- 게스트도 `SessionUser`다. 권한 검사 코드를 게스트용으로 따로 만들지 않는다
- IP를 DB나 앱 로그에 남기지 않는다(D-65)
- Turnstile 토큰과 secret을 로그에 남기지 않는다
- V11의 기존 계정 변환은 되돌릴 수 없다. 그 PR은 현의 확인을 받고 머지한다

## 10. 롤백
- 코드 롤백: 이전 이미지로 되돌리면 `POST /api/guest`가 없어지고 로그인 화면이 돌아온다. V11 컬럼 변경은 남아도 예전 코드가 동작한다(NULL은 게스트 행에만)
- 변환된 기존 계정의 이메일·`sub`은 되돌릴 수 없다(백업 SEC-11에서만). 그래서 변환은 별도 PR(§12-5)로 마지막에 머지한다

## 11. Claude가 정한 것 (현 확인 없음, 바꾸려면 한 줄로)
1. 게스트 신원은 새 쿠키가 아니라 지금의 세션(30일, 쓸 때마다 연장)을 그대로 쓴다
2. 게스트는 처음 쓰려 할 때 만든다(보기만 하면 만들지 않음)
3. Turnstile은 게스트 만들 때 한 번만(게시마다 묻지 않음)
4. 안내 창의 시작하기 = 동의. 따로 동의 화면을 띄우지 않는다
5. 게스트에게 로그아웃은 없고 "이 기기 기록 모두 지우기"만
6. 쿨다운 기본 0 → 1분(환경변수로 바꿀 수 있음)
7. D-42는 유지하고 UNCHECKED 회로 차단(10분 20개)만 더한다
8. 기존 일반 Google 계정은 게스트로 바꾸고 이메일·`sub`를 지운다 (현 확인, 2026-12-10)

## 12. PR 순서
1. 이 명세 + D-68 (문서만)
2. 백엔드 게스트: V11 컬럼(변환 제외), `POST /api/guest`, Turnstile, 전체 상한, 관리자만 로그인, `/api/me` `guest`, 문서(API·DB·SEC-04·SEC-13)
3. 남용 방지: 회로 차단, 쿨다운 1분, nginx `guest` 제한, 관리자 일시 중지 API·버튼
4. 프론트: 안내 창·Turnstile, 다시 연결, 메뉴, 로그인 링크·동의 화면 제거, `/admin` 로그인, CSP, `privacy.html`, 관리자 일시 중지 버튼
   + 백엔드 관리자 전용 로그인(`ADMIN_ONLY`) + 기존 계정 변환(V13, 현 확인 2026-12-10). 로그인을 막는 일과 변환이 같이 배포돼야 해서 한 PR로 묶음
5. (4에 합침)
6. 보안 점검(SEC 전체, `/gf-security`), 명세 MERGED 표시

---

## 리뷰 기록 (/gf-review가 추가)

## QA 기록 (/gf-qa가 추가)

## 보안 감사 기록 (/gf-security가 추가, 해당 시)

- 2026-12-10: 바뀐 영역(게스트 생성, Turnstile, 관리자 전용 로그인, 게스트 일시 중지, V13) 점검. 기록 `docs/security-audits/2026-12-10-anonymous.md`. 막는 문제 없음.

## 배포 기록 (/gf-deploy-check가 추가)

- 2026-12-10: main 2981d58, CI·Deploy 성공. 운영 사이트에서 펜 → "낙서 시작하기" 창에 Turnstile 위젯 표시(사이트 키 적용), `/admin`에 "관리자만 볼 수 있어요" + 관리자 로그인 링크 확인. Turnstile 통과 후 게시는 사람이 확인할 몫(자동화로 통과하지 않음).
