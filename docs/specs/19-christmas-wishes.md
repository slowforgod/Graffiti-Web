# 19-christmas-wishes: 크리스마스 소원 트리

- **상태**: IN_PROGRESS
- **승인자**: 현 / 승인일: 2026-12-17 (KST)
- **브랜치**: `feat/19-christmas-wishes`
- **선행 명세**: 18-anonymous(게스트, Turnstile, MERGED), 10a-admin-takedown(관리자 로그인)
- **이 작업의 규칙**: [`.claude/rules/christmas.md`](../../.claude/rules/christmas.md)가 루트 `CLAUDE.md`보다 우선한다
- **참고 문서**: 결정 [`docs/christmas/DECISIONS.md`](../christmas/DECISIONS.md)(W-xx) · API [`docs/christmas/API.md`](../christmas/API.md) · 테이블 [`docs/christmas/DB.md`](../christmas/DB.md). 이 명세는 그 내용을 복사하지 않고 번호로 가리킨다. **구조와 흐름은 이 명세(§5)가 원본이다**

## 1. 왜 (Why)
연말(2026-12-17 ~ 12-31)에 사람들의 소원을 모아 한 그루 트리에 걸고, 무엇을 바라는지 키워드 분포로 보여 주려 한다. 낙서장보다 참여가 쉬운(글 한 줄) 시즌 행사로 첫 화면(`/`)을 바꾸고, 낙서장은 `/graffiti`에서 그대로 운영한다.

## 2. 근거 문서
| 종류 | ID | 이 명세와의 관계 |
|---|---|---|
| 결정 | W-01 ~ W-14 | 이 명세의 모든 결정. 낙서장 규칙과 다른 점은 W-14 표 |
| 결정 | D-68 | 게스트와 Turnstile을 그대로 쓴다(W-03) |
| 결정 | D-63, D-65 | 기기 기록 지우기(`DELETE /api/me`)가 소원도 지운다(W-13), 처리방침 고지 |
| 결정 | D-22, D-23 | 작성자 비공개, 관리자 지정과 권한 |
| 결정 | D-70 | 낙서장 원장에서 이 문서를 가리키는 항목 |
| 불변 조건 | INV-01~13 | 소원에는 W-14의 예외만 적용. 낙서장 쪽 동작은 바뀌지 않는다 |
| 보안 | SEC-01·02·03·07·08·09·13·15·18 | 그대로 적용(거부 테스트 §7) |
| 보안 | SEC-05·12·14 | 소원 예외(W-14) |
| API | 소원 `API.md` §1~5 | 새 엔드포인트, 에러 코드, 파일 형식 |
| API | 낙서장 `API.md` §1 `DELETE /api/me` | 지우는 범위에 소원 추가(문서만, 코드는 외래 키) |
| DB | 소원 `DB.md` §1 | `V15__wish.sql`: `wish`, `wish_action`, `wish_keyword_report` |

PROPOSED 의존: W-03(차단·관리자), W-04(세는 방법), W-08(자리 공식), W-09(캐시·ETag), W-10(파일 형식), W-11(로그인 흐름·기록), W-13(문구·외래 키). 승인하면 함께 ACCEPTED로 본다.

## 3. 범위
**포함**
- 주소: `/christmas`, `/christmas/admin`, `/graffiti`, `/`의 시즌 리다이렉트(W-02)
- 소원 쓰기·고치기·지우기, 개인 3개, 전체 분당 20개, 기간(W-04~W-06, W-12)
- 자라는 트리, 미터 표시, 눈금, 작은 트리, 10초 갱신, 휴대폰 우선(W-08, W-09)
- 키워드 분포 보기(걸린 소원이 있는 사람만), 관리자 내려받기·미리보기·올리기(W-10)
- 관리자 목록·검색·수정됨 표시·숨기기·복구·기록(W-11)
- 시작 창·`privacy.html` 문구, 기기 기록 지우기에 소원 포함(W-13)

**제외 (NOT in scope)**
- 내용 검사(금칙어, AI, ML), 신고 — W-07, 현 결정
- 좋아요, 댓글, 작성자 표시 — 현 결정
- 실시간 자동 키워드 분류, 서버의 AI 호출 — W-10
- 트리 여러 그루, 카드 위치 직접 고르기 — 현 결정(한 그루, 자동 배치)
- 관리자 차단·일괄 숨김·이유 입력 — 요구된 관리자 기능 네 가지에 없음(W-11)
- 로그인 후 `/christmas/admin`으로 바로 돌아오기 — 로그인 코드를 고쳐야 해서 뺌(W-11). `TODOS.md`
- 시즌 뒤 소원 일괄 삭제·보관 기간 자동 만료 — `TODOS.md`
- 낙서장에서 트리로 가는 링크, 트리에서 낙서장으로 가는 링크 — 현 결정

## 4. 현재 상태 (검증된 사실, 2026-12-16 `origin/main` a127d1d)
- 소원 관련 코드·테이블·문서 없음. 마이그레이션은 `V14__page_without_max_lifetime.sql`까지
- 화면 경로: 라우터 라이브러리 없음. `frontend/src/main.tsx`가 `App`을 그리고, `App.tsx`가 `pathname === '/admin'`(`admin/adminApi.ts`의 `ADMIN_PATH`)이면 관리자 화면, 그 밖의 모든 경로는 캔버스. nginx는 모든 화면 경로에 `index.html`(`deploy/nginx/locations.conf`의 `location /`)
- `/admin`의 "캔버스로" 링크 두 개가 `href="/"`(`frontend/src/admin/AdminScreen.tsx`)
- 게스트: `POST /api/guest`(`auth/MeController`, `TurnstileVerifier`, `GuestGate` 분당 고정 창), 화면 `frontend/src/auth/GuestStart.tsx`(문구가 낙서용으로 고정), `auth/turnstile.ts`, `auth/me.ts`의 `becomeGuest`, `withdraw`
- 권한: `@CurrentUser(Access.AUTHOR|LOGIN)`(`auth/CurrentUserArgumentResolver`), `/api/admin/**`는 `ApiGuards.admin()`이 경로로 관리자 전용 + 관리자 초당 상한, 로그인 사용자 변경 요청 초당 상한 `ApiGuards.writes()`
- `SecurityConfig`: 공개는 `GET /api/me`, `GET /api/pages/**`, `POST /api/feedback`, `POST /api/guest`, 그 밖의 `/api/**`는 인증 필요(401 JSON)
- 에러: `common/error/ErrorCode` enum + `ApiException` + `GlobalExceptionHandler`, 프론트 `api/client.ts`의 `apiFetch`, `ApiError`
- 관리자 로그인 성공·실패는 항상 `/admin`으로(`auth/LoginSuccessHandler`, `LoginFailureHandler`)
- 탈퇴·기기 기록 지우기: `doodle/WithdrawalService` → 큐 안에서 `JdbcPostStore`가 `DELETE FROM users WHERE id = :userId`(외래 키 순서대로 낙서장 행을 먼저 지움)
- 설정: `config/GraffitiProperties`(`@ConfigurationProperties("graffiti")`, record). 모르는 하위 키(`graffiti.wish`)는 무시된다(Spring Boot 기본 `ignoreUnknownFields=true`)
- 처리방침 `frontend/public/privacy.html`: §1 수집 항목, §2 보관 기간, §3 처리 위탁·국외 이전

## 5. 설계

### 5.1 흐름

```
[화면 경로]  (브라우저, frontend/src/main.tsx)
  /christmas, /christmas/admin ──▶ lazy import('./christmas/ChristmasRoot')   (낙서장 번들과 분리)
  /                         ──▶ GET /api/wishes/season (2초 시간 제한)
                                  rootRedirect=true ─▶ location.replace('/christmas')
                                  false·실패·시간 초과 ─▶ 낙서장 App
  /graffiti, /admin, 그 밖  ──▶ 낙서장 App (지금과 같음)

[새 소원]  POST /api/wishes   (큐 없음, W-14 INV-01 예외)
  Security: CSRF, 인증 ─▶ ApiGuards.writes() 초당 상한
  WishController: @CurrentUser(AUTHOR)  ─ 차단 403 BANNED
  WishService.create
    WishSeason.phase(clock)            ─ BEFORE 403 WISH_NOT_OPEN / CLOSED 403 WISH_CLOSED
    WishText.normalize(text)           ─ 400 VALIDATION_FAILED (BLANK|TOO_LONG|CONTROL_CHAR|TOO_MANY_CODE_POINTS)
    WishStore.slotsOf(user)            ─ 빈 칸 없음 409 WISH_LIMIT_REACHED
    WishMinuteGate.tryAcquire()        ─ 429 WISH_BUSY (retryAfterSec)
    WishStore.insert(user, slot, text) ─ uk_wish_user_slot 충돌 ─▶ 한 번 다시 읽고 재시도 ─▶ 그래도 없으면 409
    WishBoard.invalidate()
  201 ─▶ 브라우저가 즉시 내 카드를 그림 + GET /api/wishes/mine 새로 읽기

[트리 보기]  10초마다 (탭이 보일 때만)
  GET /api/wishes  (If-None-Match) ─▶ WishBoard.snapshot()  (메모리, 바뀔 때만 새로 만듦)
     ─▶ ShallowEtagHeaderFilter ─▶ 304 또는 200 { heightCm, count, wishes[] }
  브라우저: treeLayout(wishes, tree설정) ─▶ 카드 자리, 내 id 집합으로 강조

[키워드 보기]  GET /api/wishes/keywords  @CurrentUser(LOGIN)
  WishStore.hasActive(user) 아니면 403 WISH_KEYWORDS_LOCKED ─▶ 최신 wish_keyword_report

[관리자 키워드]  /christmas/admin
  내려받기 GET /api/admin/wishes/export ─▶ (관리자) Claude에게 전달 ─▶ 결과 파일 선택
  ─▶ POST .../keywords/preview  (KeywordReportParser 검사만)  ─▶ 미리보기 표
  ─▶ "올리기" POST .../keywords (같은 검사 + INSERT)  ─ 틀리면 400 WISH_KEYWORDS_INVALID, 이전 결과 유지

[숨기기/복구]  POST /api/admin/wishes/{id}/hide|restore
  ApiGuards.admin() ─▶ 한 트랜잭션: 조건부 UPDATE(이전 상태) + wish_action INSERT ─ 0행 409 STATE_CONFLICT
  WishBoard.invalidate()

[기기 기록 지우기]  DELETE /api/me (기존 코드 그대로)
  JdbcPostStore: DELETE FROM users ─▶ fk_wish_user ON DELETE CASCADE ─▶ wish, wish_action 함께 삭제
  (낙서장 코드는 소원을 모른다. WishBoard는 다음 갱신 주기(snapshot 최대 나이)에 반영 — §5.2)
```

### 5.2 백엔드 (`backend/src/main/java/kr/ac/khu/graffiti/wish/`, 12개)

| 파일 (예정) | 역할 |
|---|---|
| `WishProperties.java` | `@ConfigurationProperties("graffiti.wish")` record, `@Validated`. 소원 수치의 유일한 위치(W-14 INV-10) |
| `WishWebConfig.java` | `@EnableConfigurationProperties(WishProperties)`, `/api/wishes`에만 `ShallowEtagHeaderFilter` 등록 |
| `WishSeason.java` | 순수. `Clock`과 `opens-at`/`closes-at`으로 `BEFORE/OPEN/CLOSED`(W-12) |
| `WishText.java` | 순수. 앞뒤 `White_Space` 떼기, 자소 클러스터 세기(`BreakIterator`), 제어 문자·코드 포인트 검사(W-04) |
| `TreeHeight.java` | 순수. 카드 수 → cm(W-08) |
| `WishMinuteGate.java` | 순수(+`Clock`). 시계 기준 분당 고정 창 카운터, 남은 초 계산(W-06) |
| `KeywordReportParser.java` | 순수. 올린 JSON을 API.md §5.2 규칙으로 검사, 틀린 위치를 `field`로(W-10) |
| `WishStore.java` | JDBC(`NamedParameterJdbcTemplate`). DB.md §2의 쿼리 |
| `WishBoard.java` | 걸린 소원 목록·높이 스냅숏을 메모리에 둠. 쓰기 경로가 `invalidate()`, 그 밖의 삭제(외래 키)는 `board-max-age`(5초)가 지나면 다시 읽어 반영 |
| `WishService.java` | 쓰기·고치기·지우기·내 소원·키워드 열람 자격. 검사 순서는 API.md §3 |
| `WishController.java` | `/api/wishes/**` |
| `WishAdminController.java` | `/api/admin/wishes/**`(목록, 기록, 숨기기, 복구, 내려받기, 미리보기, 올리기) |

설정값 (`application.yml`의 `graffiti.wish`, 모두 `WishProperties`):
```
opens-at: 2026-12-17T06:00:00+09:00   closes-at: 2027-01-01T00:00:00+09:00   root-redirect: true
max-length: 50   max-code-points: 500   max-per-guest: 3   creates-per-minute: 20
poll-interval: 10s   board-max-age: 5s   admin-page-size: 20
tree: { base-height-cm: 100, step-cm: 10, cards-per-step: 5 }
keywords: { max-keywords: 30, keyword-max-length: 20, max-file-bytes: 65536 }
```
검증: `opens-at < closes-at`, 양수 값, `max-per-guest ≤ 9`(DB `ck_wish_slot`). 틀리면 시작 실패.

Search Before Building:
- ETag: Spring `ShallowEtagHeaderFilter`(spring-web, 응답 본문 해시로 `ETag`·`304`) — https://docs.spring.io/spring-framework/reference/web/webmvc/filters.html#filters-shallow-etag
- 자소 클러스터: JDK 20부터 `java.text.BreakIterator.getCharacterInstance()`가 확장 자소 클러스터를 따른다(JDK-8291660). 브라우저 `Intl.Segmenter`(MDN, 모든 최신 브라우저 지원)
- 분당 상한: Spring에 내장 속도 제한이 없고, 저장소에 같은 방식의 `GuestGate`가 있다. 공유를 위해 낙서장 클래스를 고치지 않고 같은 방식의 작은 클래스를 둔다(W-06)
- 개인 한도 동시성: DB 유일 키(W-05). 잠금·큐 없음

### 5.3 프론트 (`frontend/src/christmas/`)

| 파일 (예정) | 역할 |
|---|---|
| `ChristmasRoot.tsx` | `/christmas` → `TreeScreen`, `/christmas/admin` → `admin/WishAdminScreen`. `GET /api/me`는 기존 `auth/me.ts` |
| `rootRedirect.ts` | `/`에서 시즌 조회 후 이동 여부(2초 시간 제한, 실패 시 이동 안 함) |
| `wishApi.ts` | 소원 API 호출(기존 `api/client.ts`의 `apiFetch`, `ApiError`) |
| `wishLength.ts` | 순수. `Intl.Segmenter`로 W-04와 같은 세기·검사 |
| `wish-length-cases.json` | 글자 수 사례(이모지, 결합 문자, 공백, 제어 문자). 이 파일 하나를 프론트와 백엔드 테스트가 함께 읽는다 |
| `kst.ts` | 순수. 화면에 쓰는 날짜·시각을 기기 시간대와 상관없이 한국 시각으로(W-12) |
| `treeLayout.ts` | 순수. 카드 자리(W-08), 눈금, 이미지 쌓기(`stackArt`: 밑동 → 가지 층을 치마처럼 겹쳐 위로 → 꼭대기. 위 조각이 항상 앞, 층마다 폭 같음, 층 간격은 10cm(5장)이되 층이 낮은 좁은 화면에서는 빈틈이 없도록 더 촘촘히) |
| `TreeScreen.tsx` | 화면 전체. 10초 갱신(`document.hidden`이면 쉼), 상태(공개 전, 마감) 안내, 시작 창 |
| `TreeView.tsx` | `stackArt`대로 놓은 이미지와 꼬리표, 누르면 뜨는 메모지 창. 이미지 비율은 파일에서 읽음. 가지 그림은 `LAYER_ART`(지금 두 장)를 번갈아 씀 |
| `WishCard.tsx` | 메모지 위 글(React 텍스트), 내 소원 강조. 긴 글은 메모지 틀에 들어갈 때까지 글자를 줄임(18px→12px, AC-20) |
| `WishTag.tsx` | 트리에 다는 꼬리표 버튼. 글은 없고, 누르면 그 소원의 메모지를 띄움(W-15) |
| `HeightRuler.tsx`, `MiniTree.tsx` | 미터 표시와 눈금, 작은 트리(누르면 스크롤) |
| `WishComposer.tsx` | 쓰기·고치기, 남은 글자 수, 에러 문구 |
| `MyWishes.tsx` | 내 소원(숨겨진 것 표시), 고치기·지우기, "이 기기 기록 모두 지우기"(기존 `withdraw()`) |
| `KeywordPanel.tsx` | 키워드 분포("M월 D일 기준"), 잠김 안내 |
| `christmas.css` | 소원 화면 스타일(낙서장 `app.css`와 따로) |
| `assets/` | `tree-top.png`, `tree-branch.png`·`tree-branch-2.png`(번갈아 쌓는 가지 층), `tree-trunk.png`, `wish-tag.png`(트리의 꼬리표), `wish-memo.png`(글을 쓰고 보는 메모지, W-15). 처음엔 임시 도형 PNG. 현이 준 이미지로 **같은 이름의 파일을 덮어쓰면 끝**(코드 수정 없음) |
| `admin/WishAdminScreen.tsx` | 목록(검색, 수정됨, 상태), 숨기기·복구, 기록 펼치기, 내려받기, 키워드 올리기. 휴대폰 한 줄 목록 |
| `admin/wishAdminApi.ts`, `admin/KeywordUpload.tsx` | 관리자 API, 파일 고르기 → 미리보기 → 올리기 |

테스트는 같은 폴더에 `*.test.ts(x)`(저장소 관례).

### 5.4 고치는 기존 파일 (이 목록 밖은 고치지 않는다)

| 파일 | 고치는 내용 | 이유 |
|---|---|---|
| `frontend/src/main.tsx` | 경로별 진입(§5.1), 소원은 `lazy` import | 주소 연결(W-02) |
| `frontend/src/admin/AdminScreen.tsx` | "캔버스로" 링크 `href="/"` → `"/graffiti"` (2곳) | `/`가 트리가 되면 낙서장으로 못 돌아감(W-02) |
| `frontend/src/auth/GuestStart.tsx` | 선택 prop `copy`(제목, 소개, 남는 것, 목적, 보관 기간, 추가 안내). 없으면 지금 문구 그대로 | 시작 창 재사용(W-13). 복사 금지 |
| `frontend/src/auth/AuthBar.tsx` | 게스트 기록 지우기 확인 문구에 "건 소원" 추가 | 지우는 범위가 넓어짐(W-13) |
| `frontend/src/App.test.tsx`, `frontend/src/admin/AdminScreen.test.tsx`, `frontend/src/auth/GuestStart.test.tsx` | 위 세 파일의 바뀐 문구·링크·`copy` prop을 확인하는 단언 추가(기존 단언은 지우지 않음) | 기존 화면의 바뀐 동작을 테스트로 지킴 |
| `frontend/public/privacy.html` | §1 수집 항목에 소원 글, §2 보관, §3 Anthropic 국외 이전, 실명·연락처 금지 안내 | W-13 |
| `backend/.../config/SecurityConfig.java` | `GET /api/wishes`, `GET /api/wishes/season` 공개 | 비로그인도 트리를 봄 |
| `backend/.../common/error/ErrorCode.java` | 소원 에러 코드 7개(소원 `API.md` §1) | 공통 에러 형식 재사용 |
| `backend/src/test/.../common/error/ErrorCodeTest.java` | 위 7개를 기대 표에 추가(소원 `API.md` §1을 따름) | 에러 코드 표와 enum이 같은지 지키는 기존 테스트 |
| `backend/src/main/resources/application.yml` | `graffiti.wish` 블록 | W-14 INV-10 |
| 새 마이그레이션 `V15__wish.sql` | 소원 `DB.md` §1 | 폴더 밖 허용 항목 |
| 문서: `docs/DECISIONS.md`(D-70), `docs/API.md`(§1 `DELETE /api/me` 범위, 화면 경로), `docs/DB.md`(탈퇴 시 외래 키로 소원 삭제), `docs/ARCHITECTURE.md`(배포 그림의 화면 경로 한 줄), `TODOS.md` | 소원 때문에 낙서장 동작이 바뀌는 부분만. **명세 PR에서 이미 반영**(구현 때는 실제 동작과 다르면만 고침) | 문서 분리 규칙 |

`doodle`, `page`, `realtime`, `moderation`, `canvas`, `ui` 등 낙서장 코드는 고치지 않고 소원을 참조하지 않는다. 확인 방법: 구현 PR에서 `grep -rn "wish\|christmas"`가 위 표의 파일과 소원 폴더에서만 나와야 한다(§7 AC-48).

## 6. 실패 모드

| 경로 | 실패 상황 | 처리 (사용자에게 보이는 결과) | 테스트 |
|---|---|---|---|
| `/` 리다이렉트 | 시즌 조회 실패·2초 초과 | 낙서장을 보여 줌(지금과 같음) | 화면: `rootRedirect.test.ts` |
| 새 소원 | 더블클릭·여러 탭에서 동시에 4번째 | 유일 키로 3개까지만, 나머지 409 "소원은 3개까지…" | 통합: 동시 요청 `WishConcurrencyIT` |
| 새 소원 | 전체 분당 상한 | 429 + "지금 소원이 많이 몰렸어요. 잠시 후 다시 걸어주세요" | 단위 `WishMinuteGateTest`, 통합 |
| 새 소원 | 네트워크 끊김(응답 못 받음) | 버튼 다시 켜고 "걸지 못했어요. 다시 시도해 주세요". 서버엔 들어갔을 수 있으니 `mine`을 다시 읽어 맞춤 | 화면: `WishComposer.test.tsx` |
| 새 소원 | 게스트가 아님 | 시작 창(Turnstile) → 게스트 된 뒤 이어서 쓰기 | 화면: `TreeScreen.test.tsx` |
| 새 소원 | 시작 창에서 Turnstile 실패·일시 중지 | 기존 `GuestStart` 문구 그대로 | 기존 `GuestStart.test.tsx` + 문구 prop 테스트 |
| 고치기·지우기 | 그사이 관리자가 숨김 | 409 "관리자가 숨긴 소원은…", 내 목록 다시 읽기 | 통합 |
| 고치기·지우기 | 오래된 화면(이미 지운 소원) | 404 → 내 목록 다시 읽기 | 통합 |
| 쓰기 | 공개 정각·마감 정각 경계 | 서버 `Clock` 기준. 화면이 먼저 열려 있어도 서버가 거부하고 문구 표시 | 단위 `WishSeasonTest`, 통합 |
| 트리 갱신 | 서버 오류·오프라인 | 마지막 트리를 그대로 두고 다음 주기에 다시 시도. 3번 연속 실패면 "새 소원을 불러오지 못하고 있어요" 띠 | 화면: `TreeScreen.test.tsx` |
| 트리 갱신 | 기기 기록 지우기로 다른 사람 소원이 외래 키로 사라짐 | `board-max-age`(5초) 뒤 반영 | 통합: `WishBoardIT` |
| 키워드 | 걸린 소원 없음 | 403 → "소원을 걸면 모두의 소원 키워드를 볼 수 있어요" | 통합, 화면 |
| 키워드 | 내 마지막 소원이 숨겨짐 | 다음 조회부터 잠김 | 통합 |
| 키워드 올리기 | 형식 틀림, 너무 큼(64KB 초과) | 400/413 + 틀린 위치, 이전 결과 유지 | 단위 `KeywordReportParserTest`, 통합 |
| 키워드 올리기 | 미리보기 뒤 다른 파일로 바꿈 | "올리기"는 미리보기한 그 본문을 다시 보냄(서버가 다시 검사) | 화면: `KeywordUpload.test.tsx` |
| 숨기기·복구 | 두 관리자가 동시에 | 하나만 성공, 다른 쪽 409 STATE_CONFLICT "이미 다른 처리가…" + 목록 새로 읽기 | 통합 |
| 관리자 화면 | 로그인 안 됨 | "관리자 로그인" 링크 + "로그인 후 이 주소로 다시 오세요"(W-11) | 화면 |
| 기기 기록 지우기 | 트리 화면에서 실행 | 확인 창(낙서·좋아요·소원 모두) → 204 → 게스트 아님 상태로 트리 다시 읽기 | 화면, 통합 `WishWithdrawalIT` |
| 설정 | `opens-at ≥ closes-at` 등 잘못된 값 | 앱 시작 실패(조용히 틀리지 않음) | 단위 `WishPropertiesTest` |
| XSS | 글에 `<img onerror>`, `<script>` | 글자로만 보임 | 화면 `WishCard.test.tsx`, QA |

critical gap: **0**

## 7. 수용 기준 (Given / When / Then)

**주소와 기존 낙서장**
- [ ] AC-1: 공개 후 `root-redirect=true`에서 / `/`를 열면 / `/christmas`로 옮겨진다
- [ ] AC-2: 공개 전(`now < opens-at`)에 / `/`를 열면 / 낙서장이 그대로 보이고 주소는 `/`다
- [ ] AC-3: `root-redirect=false`에서 / 공개 후 `/`를 열면 / 낙서장이 보인다
- [ ] AC-4: 언제든 / `/graffiti`를 열면 / 낙서장 캔버스가 보이고 그리기·게시·검사가 지금처럼 동작한다
- [ ] AC-5: 언제든 / `/admin`을 열면 / 기존 관리자 화면이 동작하고 "캔버스로"는 `/graffiti`로 간다
- [ ] AC-6: 트리 화면에서 / 링크를 찾으면 / 낙서장으로 가는 링크가 없다

**글**
- [ ] AC-7: 게스트가 / 빈 글 또는 공백만 있는 글로 쓰면 / 400 `VALIDATION_FAILED`(`BLANK`)
- [ ] AC-8: 게스트가 / 50자 글을 쓰면 / 201. 51자는 400(`TOO_LONG`)
- [ ] AC-9: 게스트가 / 이모지 50개(👨‍👩‍👧, 🇰🇷 포함)를 쓰면 / 201(각각 한 글자). 51개는 400
- [ ] AC-10: `wish-length-cases.json`의 모든 사례에서 / 화면과 서버가 글자 수를 세면 / 결과와 허용 여부가 같다
- [ ] AC-11: 게스트가 / 줄바꿈이나 제어 문자를 넣으면 / 400(`CONTROL_CHAR`). 결합 문자로 코드 포인트 500개를 넘기면 400(`TOO_MANY_CODE_POINTS`)
- [ ] AC-12: 게스트가 / `<script>alert(1)</script>`, `<img src=x onerror=alert(1)>`를 쓰면 / 트리·내 소원·관리자 화면에 글자 그대로 보이고 스크립트가 실행되지 않는다

**높이와 카드**
- [ ] AC-13: 걸린 카드가 0장·4장이면 / 트리를 읽으면 / `heightCm`=100, 화면 "1.0m"
- [ ] AC-14: 5장 → 110("1.1m"), 100장 → 300("3.0m"), 500장 → 1100("11.0m")
- [ ] AC-15: 5장이 걸려 있을 때 / 하나를 본인이 지우거나 관리자가 숨기면 / 100("1.0m")
- [ ] AC-16: 카드 n장이 걸려 있을 때 / 새 카드를 걸면 / 새 카드는 가장 높은 띠(꼭대기에서 30cm 안)에 있고 기존 카드의 자리는 그대로다
- [ ] AC-17: 내가 소원을 걸면 / 응답 직후 / 내 화면에 내 카드가 강조되어 보인다. 다른 사람 화면에는 10초 안에 보인다
- [ ] AC-18: 트리 화면에서 / 높이·눈금·작은 트리를 보면 / 미터 표시가 `heightCm`과 맞고, 작은 트리를 누르면 그 높이로 스크롤된다
- [ ] AC-19: 이미지 파일을 같은 이름으로 바꾸면 / 빌드하면 / 코드 수정 없이 새 이미지가 보인다
- [ ] AC-20: 휴대폰(390×844)에서 / 트리를 열면 / 가로 스크롤 없이 카드 글이 읽히고 쓰기 버튼이 엄지 영역에 있다

**개수와 속도**
- [ ] AC-21: 게스트가 / 1·2·3번째를 쓰면 성공, 4번째는 / 409 `WISH_LIMIT_REACHED`
- [ ] AC-22: 소원이 2개인 게스트가 / 동시에 5번 쓰면 / 정확히 1개만 성공하고 합계 3개
- [ ] AC-23: 3개인 게스트가 / 하나를 지우면 / 다시 하나를 쓸 수 있다
- [ ] AC-24: 3개 중 하나가 숨겨진 게스트가 / 새로 쓰면 / 409. 숨긴 카드를 고치거나 지우면 409 `WISH_HIDDEN`
- [ ] AC-25: 같은 분 안에 / 여러 게스트가 20개를 쓰면 성공, 21번째는 / 429 `WISH_BUSY`와 "지금 소원이 많이 몰렸어요. 잠시 후 다시 걸어주세요". 다음 분에는 다시 된다
- [ ] AC-26: 개인 한도나 글 검증에 걸린 요청은 / 분당 자리를 쓰지 않는다

**일정 (한국 시간)**
- [ ] AC-27: 2026-12-17 05:59:59.999 KST에 / 쓰면 / 403 `WISH_NOT_OPEN`. 06:00:00.000에는 201
- [ ] AC-28: 2026-12-31 23:59:59.999 KST에 / 쓰기·고치기 / 성공. 2027-01-01 00:00:00.000에는 403 `WISH_CLOSED`
- [ ] AC-29: 마감 뒤 / 트리 보기, 내 소원 보기, 본인 지우기, 키워드 보기 / 성공
- [ ] AC-30: 공개 전 `/christmas`를 열면 / "12월 17일 오전 6시에 열려요" 안내가 보이고 쓰기 버튼이 없다

**권한과 보안**
- [ ] AC-31: 다른 게스트가 / 내 소원을 고치거나 지우면 / 403 `FORBIDDEN`(SEC-07)
- [ ] AC-32: 게스트·비로그인이 / `/api/admin/wishes/**` 아무거나 부르면 / 403·401(SEC-07)
- [ ] AC-33: 누구든 / `GET /api/wishes`, `/api/wishes/mine` 응답을 보면 / 남의 사용자 id·닉네임·쓴 사람 정보가 없다(SEC-13)
- [ ] AC-34: CSRF 토큰 없이 / 쓰기·고치기·지우기·관리자 변경 요청을 하면 / 403 `CSRF_INVALID`(SEC-03)
- [ ] AC-35: 요청 본문에 / `userId`나 모르는 필드를 넣으면 / 400(SEC-02)
- [ ] AC-36: 낙서장에서 차단된 게스트가 / 소원을 쓰면 / 403 `BANNED`(W-03, SEC-15)
- [ ] AC-37: 관리자 검색어에 / `' OR 1=1 --`, `%`, `_`를 넣으면 / 글자 그대로 검색된다(SEC-01)

**키워드**
- [ ] AC-38: 걸린 소원이 없는(비로그인, 0개, 숨겨진 것만) 사람이 / 키워드를 부르면 / 서버가 403 `WISH_KEYWORDS_LOCKED`(비로그인은 401), 화면은 "소원을 걸면 모두의 소원 키워드를 볼 수 있어요"
- [ ] AC-39: 관리자가 / 올바른 결과 파일을 미리보기한 뒤 올리면 / 트리 페이지에 "12월 20일 기준"(asOf의 한국 날짜)과 키워드·개수가 보인다. 다시 올리면 새 결과로 바뀐다
- [ ] AC-40: 관리자가 / 형식이 틀린 파일(필드 누락, 모르는 필드, 중복 키워드, count > total, 미래 asOf, 31개 키워드, 64KB 초과)을 올리면 / 거부되고 틀린 위치가 보이며 트리의 이전 결과가 그대로다
- [ ] AC-41: 관리자가 / 내려받기를 누르면 / API.md §5.1 형식에 걸린 소원의 번호와 글만 있고(숨긴 것 없음) 작성자·시각이 없다

**관리자**
- [ ] AC-42: 관리자가 / 목록을 열면 / 마지막으로 바뀐 순서이고, 고친 소원에 "수정됨"이 있고, 검색어가 든 글만 걸러진다
- [ ] AC-43: 관리자가 / 숨기면 / 트리에서 사라지고(높이 반영) 기록에 HIDE·시각·관리자가 남는다. 복구하면 같은 자리 규칙으로 돌아오고 RESTORE가 남는다
- [ ] AC-44: 휴대폰(390×844)에서 / 관리자 화면을 쓰면 / 가로 스크롤 없이 숨기기·복구·내려받기·올리기를 할 수 있다

**개인정보**
- [ ] AC-45: 게스트가 아닌 방문자가 / "소원 걸기"를 누르면 / 시작 창에 소원 글 수집, AI(Anthropic Claude) 분류를 위한 외부 전달, 실명·연락처 금지 안내와 처리방침 링크가 보인다
- [ ] AC-46: `privacy.html`을 열면 / 소원 글 수집, Anthropic 국외 이전(소원 번호와 글만), 실명·연락처 금지 안내가 있다
- [ ] AC-47: 소원(걸린 것·숨긴 것)과 낙서가 있는 게스트가 / 트리나 낙서장에서 "이 기기 기록 모두 지우기"를 하면 / 그 사람의 `wish`, 그 소원의 `wish_action`이 DB에서 사라지고 낙서장 기록 삭제도 지금처럼 된다

**분리**
- [ ] AC-48: 구현 PR에서 / 낙서장 패키지·폴더(`doodle`, `page`, `realtime`, `moderation`, `canvas`, `ui` 등)를 검색하면 / `wish`·`christmas` 참조가 없다. 바뀐 기존 파일은 §5.4 표와 같다

## 8. 테스트 계획
| AC | 층 | 파일 (예정) |
|---|---|---|
| 1~3 | 화면(Vitest) | `christmas/rootRedirect.test.ts` + 통합 `wish/WishSeasonIT`(`rootRedirect` 값) |
| 4, 5 | 기존 테스트 전체 통과(`./gradlew test`, `npm test`) + QA 직접 확인(`/graffiti`에서 그려 게시, `/admin` 링크) | 기존 + QA |
| 6, 20, 44 | QA 직접 확인(휴대폰 크기 브라우저) | — |
| 7~11 | 단위 `wish/WishTextTest`, `christmas/wishLength.test.ts`(둘 다 `wish-length-cases.json`), 통합 `wish/WishApiIT` | |
| 12 | 화면 `christmas/WishCard.test.tsx`, `admin/WishAdminScreen.test.tsx`(DOM에 `<script>` 요소 없음, 글자 그대로) + 기존 ESLint 규칙 + QA | |
| 13~15 | 단위 `wish/TreeHeightTest`(0,4,5,100,500), 통합 `wish/WishApiIT`(5장에서 지우기·숨기기) | |
| 16 | 단위 `christmas/treeLayout.test.ts`(새 카드 가장 높음, 기존 자리 불변, 지우면 내려옴) | |
| 17 | 화면 `christmas/TreeScreen.test.tsx`(가짜 타이머 10초, 응답 즉시 강조) + QA 두 브라우저 | |
| 18 | 화면 `HeightRuler.test.tsx`, `MiniTree.test.tsx` | |
| 19 | QA 직접 확인(임시 PNG를 다른 PNG로 바꿔 빌드) | |
| 21, 23, 24 | 통합 `wish/WishApiIT` | |
| 22 | 통합 `wish/WishConcurrencyIT`(스레드 5개 동시 POST, MySQL Testcontainers) | |
| 25, 26 | 단위 `wish/WishMinuteGateTest`(고정 `Clock`), 통합 `WishApiIT`(설정값을 작게 해 21번째) | |
| 27~29 | 단위 `wish/WishSeasonTest`(경계 ±1ms, KST), 통합 `WishApiIT`(가변 `Clock`) | |
| 30 | 화면 `TreeScreen.test.tsx` | |
| 31~37 | 통합 `wish/WishSecurityIT` | |
| 38 | 통합 `WishApiIT`, 화면 `KeywordPanel.test.tsx` | |
| 39~41 | 단위 `wish/KeywordReportParserTest`, 통합 `wish/WishAdminIT`, 화면 `admin/KeywordUpload.test.tsx` | |
| 42, 43 | 통합 `wish/WishAdminIT`(두 관리자 동시 숨기기 포함), 화면 `admin/WishAdminScreen.test.tsx` | |
| 45 | 화면 `TreeScreen.test.tsx`, 기존 `GuestStart.test.tsx`(prop 없으면 기존 문구) | |
| 46 | QA 직접 확인 | |
| 47 | 통합 `wish/WishWithdrawalIT`(`DELETE /api/me` 뒤 `wish`·`wish_action` 0행, 낙서 삭제 기존 테스트 통과) | |
| 48 | QA: `grep` 확인(`/gf-review` 체크리스트) | |
| 설정 | 단위 `wish/WishPropertiesTest`(잘못된 값이면 바인딩 실패) | |

QA 시나리오(`/gf-qa 19`): 휴대폰·데스크톱 두 브라우저로 게스트 되기 → 쓰기 3개 → 4번째 거부 → 다른 브라우저에서 10초 안에 보임 → 관리자 숨기기 → 높이 감소·키워드 잠김 → 내려받기 → (Claude 분류) → 미리보기·올리기 → 키워드 보임 → 기기 기록 지우기. 시간 경계는 `opens-at`/`closes-at`을 몇 분 뒤로 둔 로컬 설정으로 확인.

## 9. 구현 에이전트 규칙 (이 명세 전용)
- `.claude/rules/christmas.md`를 따른다. 루트 `CLAUDE.md`와 다르면 소원 작업에는 그 파일이 우선
- 소원 코드는 §5.2·§5.3 폴더에만. 기존 파일은 §5.4 표만 고친다. 그 밖이 필요하면 멈추고 묻는다(NEEDS_CONTEXT)
- 게스트·Turnstile·관리자 로그인·오류 처리·API 클라이언트는 기존 것을 import한다. 복사하지 않는다
- 낙서장 코드에서 소원 코드를 import하지 않는다(`main.tsx`의 경로 연결만 예외)
- 소원 수치는 `WishProperties`에만, 화면은 `GET /api/wishes/season` 값을 쓴다(하드코딩 금지)
- 사용자에게 보이는 문구는 W-xx와 소원 `API.md` §1의 문구 그대로
- 임시 파일, 화면 캡처, 내려받은 소원 파일은 커밋하지 않는다
- 소원 API·테이블을 바꾸면 `docs/christmas/`를 같은 커밋에서 고친다(낙서장 `API.md`·`DB.md`가 아니라)

## 10. 롤백
- **첫 화면만 되돌리기**: `graffiti.wish.root-redirect: false`로 바꿔 머지(자동 배포). `/`가 낙서장으로 돌아가고 `/christmas`는 남는다
- **기능 전체**: 구현 커밋을 되돌리는 PR. `V15`는 테이블만 더하므로 남겨 둬도 낙서장에 영향이 없다. 테이블까지 지우려면 백업 확인 뒤 `V16__drop_wish.sql`(`wish_keyword_report`, `wish_action`, `wish` 순 DROP)
- 외래 키 `ON DELETE CASCADE`는 `wish` 쪽에만 있어 낙서장 테이블 동작은 바뀌지 않는다

---

## 리뷰 기록 (/gf-review가 추가)
- 2026-12-16 · 70a0f32+dirty · CRITICAL 0 · INFO 2 · AUTO-FIX 1(§5.3·§5.4 파일 목록) · ASK 1(트리 캐시와 화면 갱신이 엇갈리면 내 새 카드가 다음 갱신(최대 10초)까지 빠져 보일 수 있음) · DONE_WITH_CONCERNS

## QA 기록 (/gf-qa가 추가)
- 2026-12-16 · 로컬(MySQL 8.4, jar + Vite), 휴대폰 390×844·PC 1280×800 · 버그 1(휴대폰에서 50자 글이 카드 아래로 잘림 → 70a0f32, 회귀 테스트 `WishCard fits its text in the card`) · 공개 전/중/마감 경계, 0·5·100·500장, 관리자, 기기 기록 지우기 확인. 캡처는 저장소 밖

## 보안 감사 기록 (/gf-security가 추가, 해당 시)
- 2026-12-16 · ebfdc3b · 범위: W-14가 적용한다고 한 SEC + 예외 3개. 소원 테스트 88개 실행(실패 0, 스킵 0) · DONE_WITH_CONCERNS

| SEC | 판정 | 근거 |
|---|---|---|
| 01 | PASS | `WishStore` 전부 이름 붙은 파라미터. 문자열로 붙는 것은 상수 열 목록과 고정 `WHERE`뿐, 검색어는 `ESCAPE '!'` · `listsByLastChangeWithSearchAndTheEditedMark` |
| 02 | PASS | 작성자는 `@CurrentUser`(세션)만, 본문은 `{"text"}` 하나만 허용 · `refusesAnythingButTheText`, `checksTheTextOnTheServer`, `nobodyChangesSomeoneElsesWish` |
| 03 | PASS | 기존 CSRF 설정 그대로 · `changesNeedTheCsrfToken` |
| 05(예외) | PASS | 서버는 LLM을 부르지 않음. 키워드 파일은 엄격 파싱 · `KeywordReportParserTest`, `previewsThenPublishesAKeywordResultAndKeepsTheLastGoodOne` |
| 06 | PASS | diff에 비밀값 없음, 새 환경변수 없음 |
| 07 | PASS | `/api/admin/**` 경로 가드 + 핸들러마다 `Access.ADMIN` · `theAdminApiRefusesEveryoneElse`, `writingNeedsASession` |
| 08 | PASS | 쓰기는 기존 `ApiGuards.writes()`(사용자별 초당 상한, `/api/**`), 새 소원은 분당 20개(W-06), nginx `/api/` IP당 20r/s · `twentyNewWishesAMinuteForEveryoneTogether` |
| 09 | PARTIAL 🟡 | 공개 `GET /api/wishes`는 IP 제한·5초 캐시·ETag가 있으나 **목록 상한이 없음**(트리 전체를 보여 주는 설계, W-08·W-09). 걸 수 있는 양이 분당 20개로 묶여 하루 최대 28,800개 · `anUnchangedTreeIsNotSentAgain` |
| 12(예외) | PASS | 소원 폴더에 `dangerouslySetInnerHTML`·`innerHTML` 없음, React 텍스트 노드 · `WishCard (W-07, AC-12)`, 실행 앱에서 `<img onerror>` 글이 글자로 보이고 실행 안 됨 |
| 13 | PASS | 트리·내보내기에 작성자 없음, 소원 패키지에 로그 없음 · `theTreeShowsNoAuthor`, `exportsNumbersAndTextOfHangingWishes` |
| 14(예외) | PASS | 숨기기·복구를 같은 트랜잭션에서 `wish_action`에 기록 · `hidesAndRestoresAndKeepsARecord` |
| 15 | PASS | 쓰기마다 DB에서 차단 확인(`Access.AUTHOR`) · `aBannedGuestWritesNoWish` |
| 16 | PASS | 새 의존성 없음(`package.json`, `build.gradle` 변경 없음) |
| 18 | PASS | 기존 게스트 시작(Turnstile, 분당 상한)을 그대로 씀, 문구만 `copy` prop |
| 10·11·17 | 해당 없음 | 인프라·ML 변경 없음 |

## 배포 기록 (/gf-deploy-check가 추가)
