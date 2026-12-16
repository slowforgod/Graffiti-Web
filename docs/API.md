# API 명세 (REST + STOMP)

> 엔드포인트나 메시지 형식을 바꾸면 이 문서를 **같은 커밋에서** 수정합니다.
> 모든 경로는 같은 도메인 기준입니다(D-02). 시각은 ISO-8601 UTC 문자열, ID는 문자열로 직렬화된 정수입니다(JS 정밀도 문제 방지).

## 0. 공통 규칙

### 인증과 CSRF
- 로그인은 세션 쿠키(`SESSION`, `HttpOnly`, `Secure`, `SameSite=Lax`)로 유지됩니다.
- 상태를 바꾸는 REST 요청(POST/PUT/DELETE)은 CSRF 토큰이 필요합니다. 서버가 `XSRF-TOKEN` 쿠키를 내려주면, 클라이언트는 같은 값을 `X-XSRF-TOKEN` 헤더로 보냅니다(SEC-03).
- 권한 표기: `공개`(비로그인 가능) / `로그인`(로그인 + 개인정보 동의 완료) / `작성자`(로그인 + 차단 아님) / `관리자`

### 에러 응답 형식
```json
{ "error": { "code": "COOLDOWN", "message": "다음 게시까지 12분 남았어요.", "details": { "retryAfterSec": 720 } } }
```

| code | HTTP | 의미 |
|---|---|---|
| `UNAUTHENTICATED` | 401 | 로그인 필요 |
| `CONSENT_REQUIRED` | 403 | 개인정보 동의 필요 |
| `FORBIDDEN` | 403 | 권한 없음 (남의 doodle 등) |
| `BANNED` | 403 | 차단된 사용자 |
| `CSRF_INVALID` | 403 | CSRF 토큰 불일치 |
| `EMAIL_NOT_VERIFIED` | 403 | Google이 이메일을 검증하지 않은 계정 (로그인 리다이렉트 결과로 전달, D-61) |
| `ADMIN_ONLY` | 403 | 관리자가 아닌 Google 계정의 로그인 (로그인 리다이렉트 결과로 전달, D-68) |
| `NOT_FOUND` | 404 | 대상 없음 |
| `PAGE_ENDED` | 409 | 현재 페이지가 아님 (INV-04) |
| `STATE_CONFLICT` | 409 | 대상의 상태가 이미 바뀜 (관리자가 이미 처리한 보류 doodle 등) |
| `VALIDATION_FAILED` | 400 | 입력 검증 실패. `details.field`, `details.reason` |
| `PAYLOAD_TOO_LARGE` | 413 | 2MB 초과 |
| `MODERATION_REJECTED` | 422 | 검사 거부. `details.category`(있을 때), `details.cooldownEndsAt`(관리자는 없음) |
| `COOLDOWN` | 429 | 게시 쿨다운. `details.retryAfterSec` |
| `RATE_LIMITED` | 429 | 요청 속도 초과 (nginx의 IP당 한도, 앱의 사용자당 한도: 관리자 API 초당 20회, 그 밖의 변경 요청 초당 10회, 11. 새 게스트는 모두 합쳐 분당 60개, D-68) |
| `TURNSTILE_FAILED` | 403 | 게스트 되기의 Cloudflare Turnstile 확인 실패 (토큰 없음·만료·재사용·다른 호스트, D-68) |
| `TURNSTILE_UNAVAILABLE` | 503 | Cloudflare 확인 서버 오류·시간 초과. 잠시 뒤 다시 (D-68) |
| `GUEST_PAUSED` | 503 | 관리자가 새 게스트를 멈춤 (D-68) |
| `INTERNAL` | 500 | 서버 오류 (내부 정보 노출 금지) |

---

## 1. 인증과 사용자

| 메서드 | 경로 | 권한 | 설명 |
|---|---|---|---|
| GET | `/oauth2/authorization/google` | 공개 | Google 로그인 시작 (Spring Security 기본). **관리자만** 쓰며 링크는 `/admin` 화면에만 있음 (D-68) |
| GET | `/login/oauth2/code/google` | 공개 | OAuth 콜백. 계정 검증(SEC-04) 후 관리자면 `/admin`으로 리다이렉트. `email_verified`가 아니면 `/admin?loginError=EMAIL_NOT_VERIFIED`, 관리자가 아니면 계정을 만들지 않고 `/admin?loginError=ADMIN_ONLY`(D-68), 그 밖의 실패(사용자 취소, Google 오류)는 `/admin?loginError=LOGIN_FAILED` |
| POST | `/api/auth/logout` | 로그인(동의 전 허용) | 세션 무효화. 204 |
| GET | `/api/me` | 공개 | 비로그인이면 `{ "authenticated": false, "turnstileSiteKey": "..." }`(키가 없으면 `null`, D-68) |
| POST | `/api/guest` | 공개(CSRF 필요) | 게스트 되기(D-68, 18). 본문 `{ "turnstileToken": "..." }`. 이미 세션 사용자면 그 사용자. 아니면 관리자 일시 중지 `503 GUEST_PAUSED` → Turnstile 실패 `403 TURNSTILE_FAILED` / Cloudflare 오류·시간 초과 `503 TURNSTILE_UNAVAILABLE` → 분당 `graffiti.guest.creations-per-minute`(60, 모두 합쳐) 초과 `429 RATE_LIMITED` → `users`에 게스트 행(동의 시각 = 지금)을 만들고 새 세션 ID에 로그인. 응답은 `GET /api/me`와 같은 형식 |
| DELETE | `/api/me` | 로그인(동의 전·차단 상태 허용) | 탈퇴(D-63). 계정과 그 사람의 낙서·좋아요·검사 기록, 소원 트리의 소원과 그 숨김 기록(외래 키로, D-70)을 DB에서 지우고, 현재 페이지의 게시된 낙서는 `doodle:removed`로 내린다. 이 세션과 다른 세션을 끝낸다. 204 |
| POST | `/api/me/consent` | 로그인(동의 전 허용) | 개인정보 동의 기록. 응답은 `GET /api/me`와 같은 형식. 다시 호출해도 최초 시각 유지 |

- 모든 `/api/**`는 비로그인이면 리다이렉트가 아니라 401 `UNAUTHENTICATED`입니다(`GET /api/me`, `POST /api/guest` 제외).
- `XSRF-TOKEN` 쿠키는 어떤 응답에서든 내려옵니다. 앱은 시작할 때 `GET /api/me`를 부르므로 첫 변경 요청 전에 쿠키가 있습니다.

`GET /api/me` (로그인 상태)
```json
{
  "authenticated": true,
  "id": "42",
  "nickname": "익명의 펭귄 #3842",
  "cursorColor": "#4F8EF7",
  "role": "USER",
  "consentRequired": false,
  "banned": false,
  "cooldownEndsAt": "2026-10-21T05:30:00Z",  // last_posted_at + post-cooldown, 지났으면 null (관리자는 늘 null)
  "guest": false                             // 게스트면 true (D-68)
}
```

## 2. 페이지

| 메서드 | 경로 | 권한 | 설명 |
|---|---|---|---|
| GET | `/api/pages/current` | 공개 | 현재 페이지 정보와 클라이언트용 설정값 |
| GET | `/api/pages/{pageId}/minimap` | 공개 | 점유율 비트맵 (현재 페이지만) |
| GET | `/api/pages/{pageId}/doodles?chunks=0,1,17` | 공개 | 청크별 게시된 doodle (현재 페이지만, 최대 144청크) |

`GET /api/pages/current`
```json
{
  "id": "12", "seq": 12, "status": "COUNTDOWN",
  "occupancyPermille": 712,
  "createdAt": "2026-10-17T03:00:00.000Z",
  "countdownStartedAt": "2026-10-21T01:00:00.000Z",
  "scheduledEndAt": "2026-10-21T07:00:00.000Z",
  "serverTime": "2026-10-21T04:12:33.120Z",
  "config": {
    "width": 7680, "height": 4320, "chunkSize": 480, "cellSize": 48,
    "zoomMin": 0.25, "zoomMax": 4.0,
    "palette": ["#000000", "#FFFFFF", "..."], "strokeWidthMin": 2, "strokeWidthMax": 16, "defaultStrokeWidth": 4,
    "fontSizeMin": 10, "fontSizeMax": 1024, "defaultFontSize": 24,
    "fonts": ["pretendard", "gowun-dodum", "galmuri", "jalnan", "kyobo-hand", "cafe24-ssurround"],
    "defaultFont": "pretendard", "textWidthPercent": 125, "minColorAlpha": 26,
    "maxBbox": 1024, "maxDrawingBbox": 1024, "maxChunks": 144,
    "postCooldownSec": 1800, "countdownWarningSec": 300, "draftIdleTimeoutSec": 600,
    "cursorIntervalMs": 100, "draftIntervalMs": 100, "heartbeatMs": 10000,
    "countdownThresholdPermille": 700, "countdownDurationSec": 21600
  }
}
```
- `width`, `height`, `chunkSize`, `cellSize`, `countdownThresholdPermille`, `countdownDurationSec`는 **현재 페이지 행의 스냅샷 값**입니다(D-06, 09에서 넘김 규칙 추가: 상태바 안내용). 나머지는 서버 설정값입니다(INV-10).
- 상단 상태바는 `createdAt`을 시작 날짜(`YY/MM/DD부터`)로 늘 보여 주고, `COUNTDOWN`일 때만 `serverTime`으로 잰 시계 차이를 반영해 `scheduledEndAt`까지 남은 시간(`N시간 N분 남음`)을 보여 줍니다. 남은 시간이 `countdownWarningSec` 이하면 큰 카운트다운과 초안 경고를 띄웁니다(D-16, 09). 카운트다운 전에는 종료 시각이 없어 `scheduledEndAt`이 `null`입니다(D-69). 종료 시각이 지나고 5초 안에 `page:turned`가 오지 않으면 `/api/pages/current`를 다시 부릅니다.
- 세 엔드포인트(`/current`, `/minimap`, `/doodles`) 모두 비로그인으로 호출할 수 있습니다.

`GET /api/pages/{pageId}/minimap`
```json
{ "cols": 160, "rows": 90, "bitmap": "<base64, 1800바이트, 행 우선, 칸 하나당 1비트>", "occupancyPermille": 712 }
```
- 비트 순서: 칸 인덱스 `row * 160 + col`의 비트는 바이트 `index / 8`의 최상위 비트부터(`0x80 >>> (index % 8)`). `page.final_occupancy_bitmap`도 같은 형식입니다.

`GET /api/pages/{pageId}/doodles?chunks=...`
```json
{
  "pageId": "12",
  "doodles": [
    { "id": "9001", "kind": "DRAWING", "bbox": { "x": 1190, "y": 330, "w": 40, "h": 30 },
      "payload": { "v": 1, "strokes": [ { "c": 3, "w": 8, "p": [1200,340,1203,342] } ] }, "likes": 3 }
  ]
}
```
- 작성자 정보는 **절대 포함하지 않습니다**(D-22). `likes`는 좋아요 수이고, 누가 눌렀는지는 주지 않습니다(D-49).
- 종료된 페이지 ID(또는 없는 ID)로 요청하면 `PAGE_ENDED`를 반환합니다(아카이브 미제공, D-17). `/minimap`도 같습니다.
- `chunks` 검증(SEC-02, SEC-09): 쉼표로 구분한 10진 정수, 각각 `0 ≤ i < 청크 수`(기본 144), 최대 `maxChunks`개(중복 포함 개수). 어기면 400 `VALIDATION_FAILED`, `details.field = "chunks"`, `details.reason`은 `required` / `too_many` / `not_a_number` / `out_of_range`. 중복은 한 번만 조회합니다.
- 청크 번호 = `cy * 16 + cx`. doodle은 bbox(`[x, x+w) × [y, y+h)`)가 걸친 청크마다 한 번 조회되지만 응답에는 한 번만, id 오름차순으로 들어갑니다.

## 3. doodle

| 메서드 | 경로 | 권한 | 설명 |
|---|---|---|---|
| POST | `/api/pages/{pageId}/doodles` | 작성자 | 게시(✓). 검증 → 쿨다운 → 모더레이션 → 게시 (ARCHITECTURE 4.1) |
| GET | `/api/me/doodles?pageId=` | 로그인 | 내 doodle ID와 bbox 목록 (선택 삭제, PNG 저장용, 08) |
| PUT | `/api/pages/{pageId}/doodles/{doodleId}` | 작성자 | 내 그림 수정(✓). 새 게시처럼 검사한 뒤 새 doodle로 바꿔 끼움 (15, D-57) |
| DELETE | `/api/doodles/{doodleId}` | 작성자 | 내 doodle 삭제 (08) |
| POST | `/api/doodles/delete` | 작성자 | 내 doodle 일괄 삭제 `{ "ids": ["1","2"] }` (최대 50개, 하나라도 남의 것이면 전체 거절, 08) |
| PUT | `/api/doodles/{doodleId}/like` | 작성자 | 좋아요(👍). 한 사람당 doodle 하나에 한 번 (14, D-49) |
| DELETE | `/api/doodles/{doodleId}/like` | 작성자 | 좋아요 취소 (14) |
| GET | `/api/me/likes?pageId=` | 로그인 | 그 페이지에서 내가 좋아요한 doodle ID 목록 (14) |
| GET | `/api/pages/{pageId}/doodles/top` | 공개 | 좋아요 많이 받은 낙서 상위 `query.top-liked`(5)개 (14, D-50) |

`POST /api/pages/{pageId}/doodles` 요청
```json
{ "kind": "DRAWING", "payload": { "v": 1, "strokes": [ ... ] } }
{ "kind": "TEXT", "payload": { "v": 1, "text": "안녕", "c": 0, "size": 24, "x": 1500, "y": 900, "f": "jalnan" }, "bbox": { "w": 52, "h": 34 } }
```
`f`(글꼴 id)는 `config.fonts` 중 하나여야 하고(아니면 `400 VALIDATION_FAILED`, `field: "f"`), 없어도 됨(글꼴 이전 클라이언트, 13). `a`(줄 정렬)는 `"center"` 또는 `"right"`만(아니면 `field: "a"`), 왼쪽은 보내지 않음(D-60). 각 줄은 bbox 너비 안에서 그 정렬로 그린다
응답
- `201` `{ "doodle": { "id", "kind", "bbox", "payload" }, "cooldownEndsAt": "...", "shrunk": false }`. `bbox`는 서버 값(그림은 캔버스로 자른 값), `payload`는 검증한 필드만 다시 만든 것. 관리자는 `cooldownEndsAt: null`. 검사가 애매하거나 실패한 낙서도 `201`로 게시되고 관리자가 사후에 확인(D-42). `shrunk: true`면 욕설이 있어 `size`를 `shrink-font-size`(10)로, bbox를 비례로 줄여 게시한 것이고 `doodle`은 줄어든 값(D-43)
- `202` `{ "held": true, "cooldownEndsAt": "..." }`: 실제 검사기가 하나도 없어서(키 없음, `unchecked=HOLD`) 관리자 검토를 기다림. 캔버스에 나오지 않고 쿨다운은 소모됨. doodle 정보는 돌려주지 않음
- `422 MODERATION_REJECTED` (쿨다운 소모됨, `details.category` = `HATE`·`SEXUAL`·`PERSONAL_INFO`, `details.cooldownEndsAt`). 이유 문장은 보내지 않음. 욕설(`PROFANITY`)만으로는 거부하지 않음
- `429 COOLDOWN` (`message` "다음 게시까지 N분 남았어요.", `details.retryAfterSec`) / `409 PAGE_ENDED` / `400 VALIDATION_FAILED` / `413 PAYLOAD_TOO_LARGE` / `403 BANNED`
- 검증 실패, 크기 초과, 끝난 페이지는 쿨다운을 쓰지 않습니다. 검사 중 페이지가 넘어가거나 서버 오류가 나면 쿨다운을 되돌립니다(D-28)

내 doodle (08, D-13)
- `GET /api/me/doodles?pageId=12` → `200 { "pageId": "12", "doodles": [{ "id": "9001", "bbox": { "x", "y", "w", "h" } }] }`. 그 페이지에 **게시된(PUBLISHED)** 내 doodle만, id 오름차순. payload는 주지 않음(필요하면 bbox가 걸친 청크를 `GET /api/pages/{p}/doodles`로 읽음). 보류·거부된 것은 없음. 현재 페이지가 아니면 `409 PAGE_ENDED`, `pageId`가 없거나 양의 10진 정수가 아니면 `400 VALIDATION_FAILED`(`field: "pageId"`)
- `DELETE /api/doodles/{id}` → `204`. 큐 안에서(INV-01) `PUBLISHED → DELETED`(`removed_at`, `removed_by` = 작성자, 행은 남음, INV-07), 칸 −1, bbox가 걸친 청크마다 `doodle:removed`, 비워진 칸은 `minimap:diff`. 쿨다운은 돌려주지 않음(INV-08)
- `POST /api/doodles/delete` `{ "ids": ["1", "2"] }` → `204`. 전부 아니면 전무: 한 트랜잭션에서 하나라도 못 지우면 아무것도 지우지 않음. `ids`는 문자열 10진 정수 1~`max-batch-delete`(50)개(중복은 한 번만, 개수는 보낸 그대로 셈). 알 수 없는 필드, 숫자 id, 형식 오류는 `400`(`details.field` = `ids`, 필드 이름 또는 `body`, `reason` = `required`/`too_many`/`not_a_number`/`unknown`/`malformed`)
- 거절(삭제 둘 다, 앞의 것부터 확인): 없는 id `404 NOT_FOUND` → 남의 doodle `403 FORBIDDEN` → 끝난 페이지의 doodle `409 PAGE_ENDED` → 게시 상태가 아님(이미 지움, 보류·거부) `409 STATE_CONFLICT`. CSRF 없음 `403 CSRF_INVALID`, 차단됨 `403 BANNED`
- "내 낙서 PNG로 저장"은 서버 API 없이 브라우저에서 만듭니다(D-13)

내 그림 수정 (15, D-57)
- `PUT /api/pages/{pageId}/doodles/{doodleId}` 본문은 게시와 같고 `kind`는 `DRAWING`만(아니면 `400`, `field: "kind"`, `reason: "not_allowed"`). 응답도 게시와 같음: `201`이면 `doodle`은 **새 id**의 낙서(`likes` 0), `202` 보류, `422 MODERATION_REJECTED`. 보류·거부면 원래 그림은 그대로
- 통과하면 큐 안에서 한 트랜잭션으로 새 행 `PUBLISHED` + 원래 행 `PUBLISHED → DELETED`(`removed_by` = 작성자, `replaced_by` = 새 id), 칸은 새 것 +1, 원래 것 −1. 새 것이 걸친 청크마다 `doodle:published`, 그다음 원래 것이 걸친 청크마다 `doodle:removed`, 칸이 바뀌면 `minimap:diff` 한 번
- 쿨다운은 게시 한 번으로 셈(`429 COOLDOWN`, 거부돼도 소모, INV-08). 좋아요는 원래 행에 남고 새 낙서로 옮기지 않음
- 거절(앞의 것부터): 본문 크기 `413` → `pageId`가 현재 페이지 아님 `409 PAGE_ENDED` → 본문 검증 `400` → 없는 id `404 NOT_FOUND` → 남의 doodle `403 FORBIDDEN` → doodle이 다른(끝난) 페이지 `409 PAGE_ENDED` → 게시 상태가 아님 `409 STATE_CONFLICT` → 텍스트 `400 VALIDATION_FAILED`(`field: "doodleId"`, `reason: "not_editable"`). 그 뒤 쿨다운·차단은 게시와 같음. 검사 중 원래 그림이 지워지면 `409 STATE_CONFLICT`(쿨다운 되돌림)

### 3a. 좋아요 (14, D-49)
- `PUT /api/doodles/{id}/like` → `200 { "id": "9001", "likes": 4, "liked": true }`. 본문 없음. 이미 눌렀으면 그대로(`likes` 변화 없음, 이벤트 없음). 새로 눌렀으면 bbox가 걸친 청크마다 `doodle:likes`
- `DELETE /api/doodles/{id}/like` → `200 { "id", "likes", "liked": false }`. 누르지 않았으면 그대로. 취소했으면 청크마다 `doodle:likes`
- 거절(앞의 것부터): `id`가 양의 10진 정수가 아님 `400 VALIDATION_FAILED`(`field: "doodleId"`) → 없는 id `404 NOT_FOUND` → 끝난 페이지의 doodle `409 PAGE_ENDED` → 게시 상태가 아님 `409 STATE_CONFLICT`. 비로그인 `401`, 동의 전 `403 CONSENT_REQUIRED`, 차단됨 `403 BANNED`, CSRF 없음 `403 CSRF_INVALID`. 사용자별 변경 요청 제한(`web.write-requests-per-second`, SEC-08)을 함께 씀
- 자기 낙서에도 누를 수 있습니다. 페이지 상태가 아니므로 큐를 거치지 않습니다(INV-01, INV-02)
- `GET /api/pages/{pageId}/doodles/top` → `200 { "pageId": "12", "doodles": [ { "id", "kind", "bbox", "payload", "likes" } ] }`. 그 페이지에 게시된 낙서 중 좋아요가 1개 이상인 것을 많은 순(같으면 id 오름차순)으로 최대 `graffiti.query.top-liked`(5)개. 모양은 청크 조회와 같고 누른 사람은 없음. 비로그인도 호출 가능. 현재 페이지가 아니면 `409 PAGE_ENDED`
- `GET /api/me/likes?pageId=12` → `200 { "pageId": "12", "doodleIds": ["9001"] }`. 그 페이지에 게시된 것 중 내가 누른 것만. 현재 페이지가 아니면 `409 PAGE_ENDED`

검증 규칙(`DoodleValidator`, SEC-02)
- `v`는 1. 그림: 획 1개 이상, 각 획 점 1개 이상(짝수 개 정수), 좌표는 캔버스 범위 안, `c`는 팔레트 인덱스 또는 자유 색 `#RRGGBB`/`#RRGGBBAA`(대문자, 알파 `FF`는 6자리로, 알파 ≥ `minColorAlpha`, D-58. 어긋나면 `details.reason`이 `not_in_palette`·`not_a_color`·`too_transparent`), `w`는 `strokeWidthMin`~`strokeWidthMax` 사이 정수, 서버가 계산한 bbox(점 최소·최대를 굵기 절반만큼 넓혀 `floor`/`ceil`) ≤ `maxDrawingBbox`²(1,024², D-48, D-62). `/app/draft`의 `points`도 같은 상한. 그림에 `bbox`를 보내면 거절
- 텍스트: `c`는 그림과 같은 규칙. 1자 이상(줄바꿈 제외, 글자 수 상한 없음, D-59), 공백만은 거절, 줄바꿈 외 제어 문자 금지, `size`는 `fontSizeMin`~`fontSizeMax` 정수(10~1,024), `(x, y)`와 상자 전체가 캔버스 안, bbox 상한(D-31: 너비 ≤ `size` × 가장 긴 줄 글자 수, 높이 ≤ `size` × 1.4 × 줄 수, 각각 1~1,024) + `size` × 줄 수 ≤ 1,024 (D-62). 자동 줄바꿈은 클라이언트가 `text`에 `\n`으로 넣어 보낸다
- 요청 본문 2MB 이하(넘으면 읽기를 멈추고 413), 알 수 없는 필드·중복 키·문자열 숫자·소수 좌표는 거절
- 실패하면 `details.field`(`strokes`, `p`, `c`, `w`, `text`, `size`, `x`, `bbox`, `kind`, `v`, 알 수 없는 필드 이름, 형식 오류는 `body`)와 `details.reason`

## 4. 관리자 (`/api/admin/**`, 관리자 전용)

- 경로 단위로 관리자만 통과합니다(역할은 요청마다 DB에서 읽음). 관리자마다 초당 `graffiti.web.admin-requests-per-second`(20)회까지, 넘으면 `429 RATE_LIMITED` (11)

| 메서드 | 경로 | 설명 |
|---|---|---|
| GET | `/api/admin/doodles?moderation=HELD\|REJECTED\|PASSED\|UNCHECKED&page=0&size=20` | 보류·거부·통과 게시·미검사 게시 내역 (작성자 이메일, 닉네임, 렌더링용 payload 포함). **07 틀, 10a에서 구현** |
| GET | `/api/admin/doodles/{id}` | doodle 상세 (작성자 이메일 포함) |
| POST | `/api/admin/doodles/{id}/restore` | HELD 또는 REJECTED → PUBLISHED (현재 페이지만). **07 틀에서 구현**. UNCHECKED 표시 해제는 아직 없음 |
| POST | `/api/admin/doodles/{id}/reject` | HELD 또는 PUBLISHED → REJECTED (끝난 페이지도 가능, 행은 남음). **07 틀, 10a에서 구현** |
| DELETE | `/api/admin/doodles/{id}` | 아무 doodle 삭제 (종료된 페이지 포함) |
| POST | `/api/admin/doodles/delete` | 일괄 삭제 `{ "ids": [...] }` |
| GET | `/api/admin/users?sort=rejects&page=0&size=20` | AI 적발 횟수 순 사용자 |
| POST | `/api/admin/users/{id}/ban` | `{ "reason": "...", "hideCurrentPageDoodles": true }` |
| POST | `/api/admin/users/{id}/unban` | 차단 해제 |
| GET | `/api/admin/actions?page=0&size=50` | 조치 기록, 최신순 (SEC-14). **07 틀에서 구현** |
| GET | `/api/admin/feedback?page=0&size=50` | "피드백 to 기획자" 응답과 선택지별 횟수 (§4a, D-66) |
| GET | `/api/admin/guests/pause` | `{ "paused": false }` 새 게스트 일시 중지 상태 (D-68) |
| PUT | `/api/admin/guests/pause` | `{ "paused": true }`로 새 게스트를 멈추거나 `false`로 다시 받음. 바뀔 때만 `moderation_action(ADMIN, PAUSE_GUESTS\|RESUME_GUESTS)`. 메모리 스위치라 서버를 다시 켜면 풀림. 이미 게스트인 사람은 계속 그림 |

07 틀에서 구현한 관리자 API (나머지는 10에서)
- 목록: `moderation` 기본 `HELD`. HELD는 오래된 순(검토 대기열), REJECTED·PASSED·UNCHECKED는 최신순. PASSED·UNCHECKED는 게시 중인 것만(`status=PUBLISHED`). `size`는 1~`graffiti.query.admin-page-size-max`(100), `page` ≥ 0, 아니면 400 `VALIDATION_FAILED`
  - 응답 `{ "items": [{ "id", "pageId", "pageEnded", "kind", "bbox", "payload", "status", "moderationState", "moderationDetail", "submittedAt", "author": { "id", "nickname", "email" }, "likes" }], "page", "size", "total" }`. `moderationDetail` 형식은 DB.md §3. `likes`는 좋아요 수(D-49). 관리자 화면은 `size=100`으로 `total`까지 모든 페이지를 읽는다(D-54)
- `restore`: `200 { "doodle": { "id", "kind", "bbox", "payload" } }`. 게시와 같이 큐 안에서 점유율 반영, 청크마다 `doodle:published`, `moderation_action(ADMIN, APPROVE|RESTORE)`. 끝난 페이지면 `409 PAGE_ENDED`(보류 그대로), 이미 처리됐으면 `409 STATE_CONFLICT`, 없으면 `404`
- `reject`: `200 { "id", "status": "REJECTED" }`, `moderation_action(ADMIN, REJECT)`. PUBLISHED였으면(필터가 놓친 낙서, D-47) 큐 안에서 칸을 빼고 청크마다 `doodle:removed`(현재 페이지일 때만), `removed_at`/`removed_by` 기록, `detail = {"from": "PUBLISHED"}`. `moderation_state`와 payload는 그대로. HELD·PUBLISHED가 아니면 `409 STATE_CONFLICT`
- `actions`: `{ "items": [{ "id", "actorType", "actorId", "action", "targetDoodleId", "targetUserId", "reason", "detail", "createdAt" }], "page", "size", "total" }`
- 관리자 화면은 `/admin`(nginx가 `index.html`로 응답). 낙서장 화면은 `/graffiti`, `/`는 소원 트리 시즌에 `/christmas`로 간다(D-70). 미리보기는 캔버스(Konva)로만 그림(SEC-12)

관리자는 메인 캔버스에서도 아무 doodle이나 선택해 `DELETE /api/admin/doodles/{id}`를 호출할 수 있습니다.

### 4a. 의견 (17-feedback, D-66)
- `GET /api/admin/feedback?page=0&size=50` → `200 { "items": [{ "id", "signedIn": false, "createdAt", "answers": [{ "question": "why-no-doodle", "choices": ["too-many-eyes", "other"], "other": "부끄러워요" }, { "question": "what-would-help", "choices": ["balance-game"], "other": null }] }], "page", "size", "total", "counts": { "why-no-doodle": { "no-topic": 3, "other": 2 }, "what-would-help": { "balance-game": 5 } } }`. 제출 하나가 항목 하나, 최신순. `answers`는 답한 문항만 문항 순서로, `choices`는 선택지 순서로. `counts`는 지금까지 각 선택지가 체크된 횟수(복수 선택이라 합이 `total`과 다를 수 있음, 한 번도 안 나온 선택지는 빠짐). 보낸 사람 정보는 없음(저장하지 않음). `size`는 1~`admin-page-size-max`(100), `page` ≥ 0, 아니면 `400`. 관리자 화면의 "의견" 탭이 `size=100`으로 `total`까지 읽는다(D-54)

## 5. 의견 보내기 "피드백 to 기획자" (17-feedback, D-66)

- `POST /api/feedback` — **공개**(비로그인도 가능), CSRF 토큰은 필요
  - 요청 `{ "answers": [ { "question": "why-no-doodle", "choices": ["no-topic", "other"], "other": "자유 의견" }, { "question": "what-would-help", "choices": ["with-friends"] } ] }`. 답하지 않은 문항은 빼고 보낸다(1개 이상). `other`는 글을 받는 선택지 `"other"`를 골랐을 때만
  - 응답 `201 { "id": "17" }`
  - 문항과 선택지 id는 `FeedbackCatalog`(서버)와 `frontend/src/feedback/feedbackApi.ts`(문구)에 있다. 모두 복수 선택
    - `why-no-doodle` "낙서를 안 하게 되는 이유가 있다면?": `no-topic`(뭘 그려야 할지 모르겠음, 주제가 없음), `embarrassed`(그림 실력이 없어서 올리기 민망함), `tools-hard`(그리기 도구가 불편함), `too-many-eyes`(익명이라도 많은 사람들이 보는 게 부담스러움), `more-fun-watching`(남의 낙서 구경하는 게 더 재밌음), `no-need`(딱히 낙서를 할 필요를 못 느낌), `other`(다른 의견, 글)
    - `what-would-help` "무엇이 있으면 낙서해 볼 것 같나요?": `balance-game`(밸런스게임), `with-friends`(친구와 같이 쓰는 기능), `other`(직접 입력, 글)
  - 검증(`400 VALIDATION_FAILED`, `details.field`/`reason`, 문항이 정해지면 `details.question`): 답이 없음 `answers/required`, 모르는 문항 `question/unknown`, 같은 문항 두 번 `question/repeated`, 선택 없음 `choices/required`, 모르는 선택지 `choices/unknown`, 같은 선택지 두 번 `choices/repeated`, `other`를 골랐는데 글이 비었음 `other/required`, 앞뒤 공백을 뺀 글이 `graffiti.feedback.other-max-length`(500)자 초과 `other/too_long`, `other`를 고르지 않고 글을 보냄 `other/not_allowed`. 본문 없음 `body/required`
  - 저장: 글은 앞뒤 공백을 빼고, 문항·선택지는 순서대로. 보낸 사람은 저장하지 않고 로그인 상태였는지(`signed_in`)만 남긴다. 차단·동의 전 사용자도 보낼 수 있다
  - 제한(SEC-08): 로그인 사용자 한 명마다, 그리고 **비로그인 전체가 함께** 초당 `graffiti.feedback.requests-per-second`(2)회, 넘으면 `429 RATE_LIMITED`. 로그인 사용자는 `web.write-requests-per-second`도 함께. nginx의 IP당 `/api/` 제한도 그대로

## 5b. 운영

| 메서드 | 경로 | 권한 | 설명 |
|---|---|---|---|
| GET | `/actuator/health` | 공개 | 헬스체크 (상세 정보 비노출). 다른 actuator 엔드포인트는 비활성화 |

---

## 6. STOMP

### 연결
- 엔드포인트: `wss://<도메인>/ws` (네이티브 WebSocket, SockJS 없음)
- 핸드셰이크 때 세션 쿠키로 사용자를 식별합니다. 비로그인도 연결과 구독은 가능하고, 전송(SEND)은 `작성자` 권한이 필요합니다.
- `Origin` 헤더가 `APP_ORIGIN`과 다르면 연결을 거절합니다(SEC-03).
- 인바운드 메시지 최대 64KB(D-27), 세션당 구독 최대 145개(청크 144 + 메타 1, D-30)
- 하트비트는 양방향 `heartbeatMs`(페이지 설정, 기본 10초)입니다. 클라이언트는 `/api/pages/current`의 `config.heartbeatMs`를 씁니다.

### 구독 (SUBSCRIBE)

| 목적지 | 권한 | 내용 |
|---|---|---|
| `/topic/page.{pageId}.chunk.{index}` | 공개 | 해당 청크의 doodle, 초안, 커서 이벤트. 현재 페이지와 0~143 범위만 허용 |
| `/topic/page.{pageId}.meta` | 공개 | 점유율, 상태, 미니맵 변경, 페이지 넘김 |
| `/user/queue/notice` | 로그인 | 개인 알림 (차단됨 등) |
| `/user/queue/errors` | 로그인 | 거절된 SEND의 에러 (연결은 유지) |

- SUBSCRIBE에 `receipt` 헤더를 넣으면, 서버가 구독을 등록한 **뒤에** `RECEIPT`를 보냅니다. 클라이언트는 영수증을 받은 뒤 REST로 조회해야 그 사이 이벤트를 놓치지 않습니다(INV-09: 구독 → 조회 → 병합).
- 허용되지 않은 목적지(지난 페이지, 범위 밖 청크, 비로그인의 `/user/**`)는 `ERROR` 프레임으로 거절하고 연결을 닫습니다. 61번째 구독은 `RATE_LIMITED`입니다.

### 전송 (SEND) — 모두 `작성자` 권한, 초당 20회 제한, 현재 페이지만(INV-04)

- 목적지는 `/app/**`만 허용합니다. `/topic/**` 등으로 직접 보내면 `FORBIDDEN`으로 거절합니다.
- 권한(`UNAUTHENTICATED`, `CONSENT_REQUIRED`, `BANNED`)과 초당 횟수(`RATE_LIMITED`)는 `ERROR` 프레임으로 거절하고 연결을 닫습니다.
- 내용이 잘못된 메시지(`VALIDATION_FAILED`, 지난 페이지의 `PAGE_ENDED`)는 연결을 유지하고 `/user/queue/errors`로 `{ "type": "error", "code": "..." }`를 보냅니다.

`/app/cursor`
```json
{ "pageId": "12", "x": 1200, "y": 800 }
```
- 클라이언트는 `config.cursorIntervalMs`(기본 100ms)마다 최대 1번 보냅니다. 서버는 좌표가 속한 청크 토픽으로 중계하고, 다른 청크로 옮기거나 연결이 끊기면 이전 청크에 `cursor:leave`를 보냅니다. 커서는 저장하지 않습니다(INV-06).

`/app/draft` (05-draft)
```json
{ "pageId": "12", "draftId": "uuid", "op": "points", "strokeIndex": 0, "c": 3, "w": 8, "points": [1200,340,1203,342] }
{ "pageId": "12", "draftId": "uuid", "op": "erase",  "strokeIndex": 2 }      // 지우개·되돌리기로 획을 없앰. 부분 지우기는 erase + 남은 조각을 새 획 points로 (D-56)
{ "pageId": "12", "draftId": "uuid", "op": "text",   "bbox": { "x": 1500, "y": 900, "w": 52, "h": 34 } }
{ "pageId": "12", "draftId": "uuid", "op": "cancel" }
```
- `draftId`는 UUID입니다. 따로 시작 메시지는 없고, 연결에서 처음 보는 `draftId`의 메시지가 초안을 시작합니다(`points`/`erase`는 그림, `text`는 텍스트). 연결당 초안은 하나이며, 다른 `draftId`가 오면 이전 초안을 `draft:cancel`합니다.
- 클라이언트는 `config.draftIntervalMs`(기본 100ms)마다 최대 1번 보냅니다. 같은 획의 다음 묶음은 앞 묶음의 마지막 점으로 시작합니다. 그리는 동안 `/app/cursor`는 보내지 않습니다(초당 20회 한도).
- 서버 검증(SEC-02): op마다 정해진 필드만(그 밖의 필드는 `VALIDATION_FAILED`), 좌표는 캔버스 안, `c`는 팔레트 인덱스 또는 자유 색(§3과 같은 규칙, D-58), `w`는 `strokeWidthMin`~`strokeWidthMax` 사이 정수, 한 묶음의 bbox(굵기의 절반만큼 확장)는 `maxBbox` 이하, `text`의 bbox는 캔버스 안이고 `maxBbox` 이하. 한 초안의 누적 본문이 2MB(`max-payload-bytes`)를 넘으면 `PAYLOAD_TOO_LARGE`. 거절은 모두 `/user/queue/errors`로 가고 연결은 유지됩니다.
- 텍스트 초안의 글자는 **서버로도 보내지 않습니다**. 다른 사용자에게는 "작성 중" 상자만 보입니다(D-33).
- 서버는 초안 내용을 보관하지 않습니다. 연결 상태에 초안 id, 종류, 닿은 청크, 누적 바이트만 둡니다(INV-06). 연결이 끊기면 닿았던 청크에 `draft:cancel`을 보냅니다.

### 브로드캐스트 이벤트 (서버 → 클라이언트)

청크 토픽 (`/topic/page.{p}.chunk.{i}`)
```json
{ "type": "doodle:published", "doodle": { "id": "9001", "kind": "DRAWING", "bbox": { "x": 466, "y": 6, "w": 28, "h": 10 }, "payload": { ... } } }   // bbox가 걸치는 청크마다, 작성자 정보 없음
{ "type": "doodle:removed", "id": "9001" }
{ "type": "doodle:likes", "id": "9001", "likes": 4 }   // 좋아요 수가 바뀔 때 bbox가 걸치는 청크마다, 누른 사람 정보 없음 (D-49)
{ "type": "draft:update", "sid": "s-ab12", "draftId": "uuid", "op": "points", "strokeIndex": 0, "c": 3, "w": 8, "points": [1200,340,1203,342] }
{ "type": "draft:update", "sid": "s-ab12", "draftId": "uuid", "op": "erase", "strokeIndex": 0 }
{ "type": "draft:update", "sid": "s-ab12", "draftId": "uuid", "op": "text", "bbox": { "x": 1500, "y": 900, "w": 52, "h": 34 } }
{ "type": "draft:cancel", "sid": "s-ab12", "draftId": "uuid" }
{ "type": "cursor", "sid": "s-ab12", "nickname": "익명의 펭귄 #3842", "color": "#4F8EF7", "x": 1200, "y": 800 }
{ "type": "cursor:leave", "sid": "s-ab12" }
```
- `sid`는 연결별 임시 ID입니다. 사용자 ID는 노출하지 않습니다.
- `points`와 `text`는 그 묶음(상자)이 닿는 청크에, `erase`와 `draft:cancel`은 그 초안이 닿았던 모든 청크에 갑니다. 두 청크를 보는 사람은 같은 묶음을 두 번 받을 수 있습니다(클라이언트가 거름). 보는 쪽은 `draftIdleTimeoutSec` 동안 소식이 없는 초안을 지웁니다.

메타 토픽 (`/topic/page.{p}.meta`)
```json
{ "type": "page:status", "status": "COUNTDOWN", "occupancyPermille": 712, "countdownStartedAt": "...", "scheduledEndAt": "..." }
{ "type": "minimap:diff", "set": [1203, 1204], "clear": [77], "occupancyPermille": 713 }        // 칸 인덱스 = row * 160 + col
{ "type": "page:turned", "newPageId": "13" }
```

개인 큐 (`/user/queue/notice`)
```json
{ "type": "banned", "reason": "..." }     // 수신 후 서버가 연결 종료
```

### STOMP 에러
`ERROR` 프레임의 `message` 헤더에 REST와 같은 에러 코드(`UNAUTHENTICATED`, `CONSENT_REQUIRED`, `BANNED`, `FORBIDDEN`, `PAGE_ENDED`, `RATE_LIMITED`, `VALIDATION_FAILED`)를 넣습니다. 본문은 같은 코드의 `text/plain`입니다. 클라이언트는 `PAGE_ENDED`를 받으면 현재 페이지를 다시 불러옵니다.

---

## 7. 내부 API: Spring → ML 서버 (D-40)

> Docker 내부 네트워크에서만 접근합니다(`http://ml:8000`). 외부에 포트를 열지 않고, nginx도 이 경로를 프록시하지 않습니다(SEC-17).
> 요청과 응답 스키마를 바꾸면 `ml/serving`의 스키마, Spring의 `MlModerationProvider`, 이 절을 **같은 PR에서** 함께 고칩니다.

| 메서드 | 경로 | 설명 |
|---|---|---|
| POST | `/v1/moderate` | 그림 doodle PNG 판정 (이미지 분류 + OCR) |
| GET | `/health` | 모델 로드 여부와 버전 |

`POST /v1/moderate` 요청 (`multipart/form-data`)
- `image`: PNG (Spring의 `DoodleRenderer`가 렌더링한 그림 doodle, 최대 1024×1024). 텍스트 doodle은 보내지 않습니다
- `requestId`: 분석마다 Spring이 만드는 UUID (로그 상관관계용, 사용자 정보 아님)

응답 `200`
```json
{
  "modelVersion": "clip-zs-2026.11.01",
  "image": {
    "label": "FLAGGED",
    "scores": { "SEXUAL": 0.81, "HATE": 0.04 }
  },
  "ocr": { "text": "인식된 글자", "confidence": 0.62 },
  "latencyMs": 840
}
```
- `scores`의 키는 `models.lock`의 `[image.thresholds]` 키와 같습니다(`docs/FILTER.md` 카테고리 이름). 카테고리마다 독립인 0~1 점수이며 `safe` 점수는 없습니다.
- `label`은 ML 서버가 `models.lock`의 임계값으로 정합니다. Spring은 `scores`도 그대로 `ml_prediction`에 저장합니다.
- `ocr.text`는 OCR이 찾은 글자 덩어리 중 신뢰도가 `models.lock`의 `[ocr] min_confidence` 이상인 것만 읽는 순서(위→아래, 왼→오)로 공백 연결한 것입니다. `ocr.confidence`는 남은 덩어리의 평균 신뢰도이고, 남은 덩어리가 없으면 `""`와 `0`입니다. `models.lock`의 OCR이 `"none"`이면 항상 `""`입니다.
- `ocr.text`가 비어 있지 않으면 Spring이 텍스트 검사 경로(금칙어 → ChatKHU → OpenAI)로 넘깁니다(D-35).
- 오류: `400`(이미지 아님, 크기 초과), `503`(이미지 모델이나 OCR 미로드, 체크섬 불일치). Spring은 응답 시간 3초 초과, 4xx, 5xx를 모두 ML 판정 없음으로 처리합니다(INV-13, D-40).

`GET /health` 응답
```json
{ "status": "UP", "modelVersion": "clip-zs-2026.11.01", "ocrVersion": "easyocr-1.7.2-ko" }
```

