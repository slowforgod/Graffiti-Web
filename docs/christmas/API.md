# 소원 트리 API

> 소원 API, 에러 코드, 내려받기·올리기 파일 형식입니다. 엔드포인트나 형식을 바꾸면 이 문서를 **같은 커밋에서** 고칩니다.
> 공통 규칙(세션 쿠키, CSRF, 에러 응답 형식 `{ "error": { "code", "message", "details" } }`, ID는 문자열, 시각은 ISO-8601 UTC)은 낙서장 `docs/API.md` §0을 그대로 따릅니다. 결정의 이유는 [`DECISIONS.md`](DECISIONS.md)(W-xx).

## 0. 권한과 공통

- 권한 표기는 낙서장과 같다: `공개` / `로그인` / `작성자`(로그인 + 동의 + 차단 아님) / `관리자`
- 게스트가 되는 길은 기존 `POST /api/guest`(D-68) 하나다. 소원 API에는 게스트를 만드는 엔드포인트가 없다
- 요청 본문의 알 수 없는 필드는 `400 VALIDATION_FAILED`(SEC-02). 작성자는 세션에서만 정한다
- `/api/**`에는 기존 제한이 그대로 걸린다: 로그인 사용자의 변경 요청 초당 상한(`ApiGuards.writes()`), 관리자 초당 상한(`ApiGuards.admin()`), nginx IP 제한
- 공개 응답에는 쓴 사람의 id·닉네임이 없다(SEC-13, W-03)

## 1. 에러 코드 (소원 전용)

공통 코드(`UNAUTHENTICATED`, `FORBIDDEN`, `BANNED`, `NOT_FOUND`, `STATE_CONFLICT`, `VALIDATION_FAILED`, `RATE_LIMITED`, `CSRF_INVALID`)는 낙서장과 같은 뜻이다.

| code | HTTP | 화면 문구(기본 메시지) | 언제 |
|---|---|---|---|
| `WISH_NOT_OPEN` | 403 | 아직 소원을 걸 수 없어요. 12월 17일 오전 6시에 열려요. | 공개 전 쓰기·고치기·지우기 (W-12). 날짜·시각은 `opens-at`(한국 시간)에서 만든다 |
| `WISH_CLOSED` | 403 | 소원 걸기가 마감됐어요. | 마감 뒤 쓰기·고치기 (W-12) |
| `WISH_LIMIT_REACHED` | 409 | 소원은 3개까지 걸 수 있어요. | 가진 소원(걸린 것 + 숨겨진 것)이 이미 `max-per-guest`개 (W-05). `details.limit` |
| `WISH_HIDDEN` | 409 | 관리자가 숨긴 소원은 고치거나 지울 수 없어요. | 숨겨진 내 소원을 고치거나 지움 (W-05) |
| `WISH_BUSY` | 429 | 지금 소원이 많이 몰렸어요. 잠시 후 다시 걸어주세요 | 전체 분당 상한 초과 (W-06). `details.retryAfterSec`(이번 분이 끝날 때까지) |
| `WISH_KEYWORDS_LOCKED` | 403 | 소원을 걸면 모두의 소원 키워드를 볼 수 있어요 | 걸린 소원이 없는 사람의 키워드 조회 (W-10) |
| `WISH_KEYWORDS_INVALID` | 400 | 키워드 결과 파일 형식이 올바르지 않아요. | 올린 파일이 §5.2 형식이 아님. `details.field`, `details.reason` |

글 검증 실패는 `400 VALIDATION_FAILED`, `details.field = "text"`, `details.reason`은 `BLANK` / `TOO_LONG` / `CONTROL_CHAR` / `TOO_MANY_CODE_POINTS` 중 하나(W-04).
남의 소원을 고치거나 지우면 `403 FORBIDDEN`, 없는 id는 `404 NOT_FOUND`.

## 2. 트리 (공개)

| 메서드 | 경로 | 권한 | 설명 |
|---|---|---|---|
| GET | `/api/wishes/season` | 공개 | 일정과 화면이 쓸 설정값. `/`의 리다이렉트 판단(W-02) |
| GET | `/api/wishes` | 공개 | 걸린 소원 전체와 트리 높이. `ETag` 지원(W-09) |

`GET /api/wishes/season` → `200`
```json
{
  "phase": "OPEN",
  "opensAt": "2026-12-16T21:00:00Z",
  "closesAt": "2026-12-31T15:00:00Z",
  "now": "2026-12-20T03:12:45Z",
  "rootRedirect": true,
  "maxLength": 50,
  "maxPerGuest": 3,
  "pollIntervalSec": 10,
  "tree": { "baseHeightCm": 100, "stepCm": 10, "cardsPerStep": 5 }
}
```
- `phase`: `BEFORE` / `OPEN` / `CLOSED` (W-12)
- `rootRedirect`: `graffiti.wish.root-redirect`가 `true`이고 `phase`가 `BEFORE`가 아닐 때만 `true`

`GET /api/wishes` → `200`, 헤더 `ETag`. `If-None-Match`가 같으면 `304`(본문 없음)
```json
{
  "heightCm": 110,
  "count": 5,
  "wishes": [
    { "id": "101", "text": "가족 모두 건강하기" },
    { "id": "105", "text": "올해 꼭 삼성들어가기 🎄" }
  ]
}
```
- 걸린(`ACTIVE`) 소원만, id 오름차순(카드 자리 순서, W-08). 숨긴 소원은 없다
- `heightCm`은 W-08 공식으로 서버가 계산한 값

## 3. 내 소원 (게스트)

| 메서드 | 경로 | 권한 | 설명 |
|---|---|---|---|
| GET | `/api/wishes/mine` | 로그인 | 내 소원(걸린 것 + 숨겨진 것)과 남은 개수 |
| POST | `/api/wishes` | 작성자 | 새 소원. 본문 `{ "text": "..." }` |
| PUT | `/api/wishes/{id}` | 작성자 | 내 소원 고치기. 본문 `{ "text": "..." }` |
| DELETE | `/api/wishes/{id}` | 작성자 | 내 소원 지우기. `204` |
| GET | `/api/wishes/keywords` | 로그인 | 키워드 분포. 걸린 소원이 1개 이상일 때만 |

`GET /api/wishes/mine` → `200`
```json
{
  "limit": 3,
  "used": 2,
  "wishes": [
    { "id": "101", "text": "가족 모두 건강하기", "status": "ACTIVE" },
    { "id": "130", "text": "…", "status": "HIDDEN" }
  ]
}
```
- `used`는 걸린 것 + 숨겨진 것(W-05). 숨겨진 소원도 본인에게는 글과 함께 보인다

`POST /api/wishes` → `201 { "id": "131", "text": "...", "status": "ACTIVE" }`
- 검사 순서: 권한(`작성자`) → 기간(`WISH_NOT_OPEN`/`WISH_CLOSED`) → 글(`VALIDATION_FAILED`) → 개인 한도(`WISH_LIMIT_REACHED`) → 전체 분당 상한(`WISH_BUSY`) → 저장
- 같은 사람이 동시에 여러 번 보내도 한도를 넘지 않는다(W-05)

`PUT /api/wishes/{id}` → `200 { "id", "text", "status" }`
- 검사 순서: 권한 → 대상(`NOT_FOUND`, 남의 것 `FORBIDDEN`) → 기간 → 숨김(`WISH_HIDDEN`) → 글. 자리는 그대로(id가 같으므로)

`DELETE /api/wishes/{id}` → `204`
- 검사 순서: 권한 → 대상 → 공개 전이면 `WISH_NOT_OPEN`(마감 뒤에는 된다) → 숨김(`WISH_HIDDEN`)
- 행을 지운다. 개인 한도 자리가 돌아온다(W-05)

`GET /api/wishes/keywords` → `200`. 올라온 결과가 없으면 `{ "report": null }`
```json
{
  "report": {
    "asOf": "2026-12-19T15:00:00Z",
    "total": 120,
    "keywords": [
      { "keyword": "취업", "count": 31 },
      { "keyword": "건강", "count": 24 }
    ]
  }
}
```
- 걸린 소원이 없으면 `403 WISH_KEYWORDS_LOCKED`(W-10). 화면은 `asOf`를 한국 시간 날짜로 "12월 20일 기준"이라 쓴다
- `keywords`는 `count` 내림차순(같으면 올린 파일의 순서)

## 4. 관리자 (`/api/admin/wishes/**`, 관리자 전용)

| 메서드 | 경로 | 설명 |
|---|---|---|
| GET | `/api/admin/wishes?q=&page=0` | 소원 목록. 마지막으로 바뀐 순서(`updatedAt` 내림차순, 같으면 id 내림차순), 한 쪽 `graffiti.wish.admin-page-size`(20)개. `q`가 있으면 글에 그 문자열이 들어간 것만(대소문자 구분 없음, `%`·`_`·`\`는 글자로 취급) |
| GET | `/api/admin/wishes/{id}/actions` | 그 소원의 숨기기·복구 기록, 오래된 순 |
| POST | `/api/admin/wishes/{id}/hide` | 숨기기. `ACTIVE`일 때만, 아니면 `409 STATE_CONFLICT`. `wish_action`에 기록 |
| POST | `/api/admin/wishes/{id}/restore` | 복구. `HIDDEN`일 때만, 아니면 `409 STATE_CONFLICT`. `wish_action`에 기록 |
| GET | `/api/admin/wishes/export` | 걸린 소원 내려받기(§5.1). `Content-Disposition: attachment` |
| POST | `/api/admin/wishes/keywords/preview` | 결과 파일 검사만. 저장하지 않음. 통과하면 정리된 결과(§3의 `report`와 같은 형식) |
| POST | `/api/admin/wishes/keywords` | 결과 파일 검사 후 저장. 그때부터 트리에 보임. `201 { "report": … }` |

목록 응답
```json
{
  "page": 0, "size": 20, "total": 342,
  "wishes": [
    { "id": "131", "text": "...", "status": "HIDDEN", "edited": true,
      "createdAt": "2026-12-19T01:02:03Z", "updatedAt": "2026-12-19T05:00:00Z" }
  ]
}
```
- `updatedAt`은 쓰기·고치기·숨기기·복구 때 바뀐다. `edited`는 본인이 한 번이라도 고쳤는지(W-11)
- 쓴 사람 정보는 관리자에게도 주지 않는다(필요한 기능이 없음)

기록 응답: `{ "actions": [ { "action": "HIDE", "at": "…", "actor": "admin@example.com" } ] }`. `actor`는 조치한 관리자의 이메일(관리자만 보는 화면, D-22). 그 관리자 계정이 지워졌으면 `null`

키워드 결과 올리기 요청은 본문이 §5.2의 JSON 그대로다(`Content-Type: application/json`). 본문 상한 `graffiti.wish.keywords.max-file-bytes`(64KB), 넘으면 `413 PAYLOAD_TOO_LARGE`.

## 5. 파일 형식

### 5.1 내려받는 파일 (`GET /api/admin/wishes/export`)

파일 이름 `wishes-YYYYMMDD-HHmm.json`(한국 시간). UTF-8 JSON. 걸린 소원만, id 오름차순. 번호와 글 말고는 넣지 않는다(작성자·시각 없음).

```json
{
  "format": "wish-export/1",
  "exportedAt": "2026-12-19T15:00:00Z",
  "count": 3,
  "wishes": [
    { "id": "101", "text": "가족 모두 건강하기" },
    { "id": "105", "text": "올해 꼭 삼성들어가기 🎄" },
    { "id": "117", "text": "취직하고 여행 가기" }
  ]
}
```

### 5.2 올리는 파일 (Claude가 만드는 결과)

```json
{
  "format": "wish-keywords/1",
  "asOf": "2026-12-19T15:00:00Z",
  "total": 3,
  "keywords": [
    { "keyword": "취업", "count": 2 },
    { "keyword": "건강", "count": 1 },
    { "keyword": "여행", "count": 1 }
  ]
}
```

**Claude에게 줄 분류 원칙** (내려받은 파일과 함께 이 절을 준다)
- `asOf`는 내려받은 파일의 `exportedAt`을 그대로, `total`은 그 파일의 `count`를 그대로 쓴다
- 한 소원에 키워드가 여러 개 붙을 수 있다. `count`는 그 키워드가 붙은 소원 수다(그래서 합이 `total`보다 클 수 있다)
- 단어가 없어도 뜻으로 넣는다("올해 꼭 삼성들어가기" → 취업). 비슷한 말은 하나로 합친다(취업/취직/입사 → 취업)
- 키워드는 짧은 한국어 명사로, 어느 키워드에도 맞지 않는 소원은 "기타"에 넣는다
- 결과는 이 형식의 JSON 하나만 낸다

**서버 검사** (하나라도 틀리면 `400 WISH_KEYWORDS_INVALID`, 이전 결과 유지)
| field | 규칙 |
|---|---|
| (본문) | JSON 객체. 위 네 필드 말고 다른 필드가 있으면 거부 |
| `format` | 정확히 `"wish-keywords/1"` |
| `asOf` | 시간대가 있는 ISO-8601 시각. 지금보다 미래가 아니고 `opens-at`보다 앞서지 않음 |
| `total` | 1 이상의 정수 |
| `keywords` | 1개 이상 `graffiti.wish.keywords.max-keywords`(30)개 이하의 배열 |
| `keywords[].keyword` | 앞뒤 공백을 뗀 뒤 1~`keyword-max-length`(20)자(W-04와 같은 방식으로 셈), 제어 문자 없음, 다른 항목과 중복 없음 |
| `keywords[].count` | 1 이상 `total` 이하의 정수. 다른 필드 없음 |

`details.field`는 `keywords[2].count`처럼 틀린 위치를 가리킨다.
