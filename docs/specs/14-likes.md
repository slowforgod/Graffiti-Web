# 14-likes: 낙서마다 좋아요(👍)

- **상태**: MERGED (PR #95), 변경 1 MERGED (PR #96), 변경 2는 IN_PROGRESS
- **승인자**: 현 (2026-12-08 요청, 결정은 Claude가 정하고 PR에 적음) / 승인일: 2026-12-08
- **브랜치**: `feat/14-likes-and-draw-ui`
- **선행 명세**: 03, 04, 06, 08

## 1. 왜 (Why)
낙서를 본 사람이 반응할 방법이 없었다. 메신저의 반응 버튼처럼 낙서마다 👍와 개수를 보여 주고, 한 사람이 한 번씩 누를 수 있게 한다. 다른 반응·댓글은 만들지 않는다.

## 2. 근거 문서
| 종류 | ID | 이 명세와의 관계 (한 줄) |
|---|---|---|
| 결정 | D-49 | 좋아요만, 한 사람당 하나, 토글, 누가 눌렀는지 비공개 |
| 결정 | D-22 | 작성자·누른 사람 정보는 공개 응답에 없음 |
| 불변 조건 | INV-01, INV-02 | 좋아요는 페이지 상태가 아니므로 큐 밖(요청 스레드)에서 처리 |
| 불변 조건 | INV-04 | 현재 페이지의 낙서만, 아니면 `PAGE_ENDED` |
| 불변 조건 | INV-07 | doodle 행은 그대로, 취소는 `doodle_like` 행만 지움 |
| 불변 조건 | INV-09 | 구독 → 조회 → 병합. 조회 중 온 `doodle:likes`는 응답 뒤에 다시 적용 |
| 보안 | SEC-02, SEC-03, SEC-07, SEC-08, SEC-13 | 권한은 세션에서만, CSRF, 사용자별 변경 요청 제한, 누른 사람 비공개 |
| API | `API.md` §2, §3a, §6 | `likes` 필드, PUT/DELETE like, GET me/likes, `doodle:likes` |
| DB | `DB.md` §2 | `doodle_like` (V7) |

## 3. 범위
**포함**
- 좋아요/취소 REST, 내 좋아요 목록, 청크 조회의 `likes`, 실시간 `doodle:likes`, 낙서 밑 👍 버튼
**제외 (NOT in scope)**
- 다른 반응·댓글: 현이 좋아요만 요청
- 누가 눌렀는지 목록: D-22(작성자 비표시)와 같은 이유로 비공개
- 내 다른 탭에 내가 누른 표시 동기화: 개수는 실시간으로 맞고, 눌림 표시는 새로고침 때 맞춰짐
- 좋아요 순 정렬·알림: 요청 없음

## 4. 현재 상태 (검증된 사실)
없음 (`backend/src/main/resources/db/migration`은 V6까지).

## 5. 설계
```
PUT/DELETE /api/doodles/{id}/like  (요청 스레드, 큐 밖)
  LikeController(@CurrentUser AUTHOR) → LikeService
    doodle 조회 → 없음 404 / 다른 페이지 409 PAGE_ENDED / PUBLISHED 아님 409 STATE_CONFLICT
    INSERT IGNORE / DELETE doodle_like → COUNT(*)
    바뀌었으면 DoodleLikesChanged 이벤트 → LikeRelay → 청크마다 doodle:likes
  ← { id, likes, liked }
클라이언트: useLikes(내 좋아요 Set, 토글) + ChunkSync(doodle:likes → DoodleStore.setLikes) + LikeLayer(👍 버튼)
```

| 파일 | 역할 |
|---|---|
| `db/migration/V7__doodle_like.sql` | 테이블 |
| `doodle/LikeQuery.java`, `LikeService.java`, `LikeController.java`, `DoodleLikesChanged.java` | REST와 이벤트 |
| `realtime/LikeRelay.java`, `RealtimeEvents.DoodleLikesEvent` | 청크 토픽 중계 |
| `doodle/ChunkDoodleQuery.java` | 청크 조회에 `likes` |
| `frontend/src/likes/*` | API, 훅, 👍 버튼 층 |
| `frontend/src/canvas/chunkSync.ts`, `doodleStore.ts` | `doodle:likes` 반영 |

설정값 추가 없음(화면 상수 `LIKE_MIN_SCALE` 0.5는 클라이언트 표시용).

## 6. 실패 모드
| 경로 | 실패 상황 | 처리 (사용자에게 보이는 결과) | 테스트 |
|---|---|---|---|
| PUT like | 같은 사람이 두 번 누름(두 탭) | PK와 INSERT IGNORE로 1개, 이벤트 없음 | `LikesIT` |
| PUT like | 그 사이 낙서가 지워짐 | `409 STATE_CONFLICT` → 안내 "좋아요를 누르지 못했어요…" | `LikesIT`, `useLikes.test` |
| PUT like | 페이지가 넘어감 | `409 PAGE_ENDED` → 새 페이지 불러오기 | `LikesIT`, `useLikes.test` |
| 실시간 | REST 응답 전에 `doodle:likes` 도착 | 버퍼에 두었다가 응답 뒤 적용 | `chunkSync.test` |
| 실시간 | 응답 뒤 재생되는 `doodle:published`에 `likes` 없음 | 알던 개수 유지 | `doodleStore.test` |
| 화면 | 같은 버튼 연타 | 응답 올 때까지 두 번째 요청 안 보냄 | `useLikes.ts`(pending) |

## 7. 수용 기준
- [x] AC-1: 작성자 권한 사용자가 👍를 누르면 개수가 1 늘고 버튼이 눌린 상태, 다시 누르면 취소
- [x] AC-2: 한 사람이 같은 낙서에 좋아요 2개를 만들 수 없음
- [x] AC-3: 다른 화면에 `doodle:likes`로 개수가 바로 반영
- [x] AC-4: 비로그인은 개수만 보고 누를 수 없음
- [x] 보안: 비로그인 401, 동의 전 403, 차단 403 BANNED, CSRF 없음 403, 숫자 아닌 id 400, 응답·이벤트에 누른 사람 없음

## 8. 테스트 계획
| 층 | 대상 | 파일 |
|---|---|---|
| 단위 | 중계 | `LikeRelayTest` |
| 통합 | REST + MySQL | `LikesIT`, `CanvasReadIT`, `PublishIT` |
| 프론트 | 저장소·동기화·훅·버튼 | `doodleStore.test`, `chunkSync.test`, `useLikes.test`, `LikeLayer.test` |
| QA 시나리오 | 두 브라우저에서 누르고 개수 확인 | 수동 (미실행) |

## 9. 구현 에이전트 규칙
- 좋아요 수를 doodle 행에 따로 저장하지 않는다(COUNT(*)가 기준)

## 10. 롤백
코드를 되돌리면 `doodle_like`는 쓰이지 않고 남는다(Flyway는 V7을 기록). 테이블을 지우려면 `DROP TABLE doodle_like`와 `flyway_schema_history`의 V7 행 삭제를 함께 한다.

## 변경 1 (2026-12-08, 현 요청, D-50)
- 👍 → ❤️, 개수는 ❤️ 왼쪽. 좋아요 0개인 낙서는 이동 도구로 눌러 고른 동안에만 버튼이 보임(`canvas/doodlePick.ts`, 점선 상자). 비로그인은 버튼을 누르면 로그인
- "공감 많이 받은 낙서": `GET /api/pages/{pageId}/doodles/top`(공개, 상위 `graffiti.query.top-liked` 5개, 좋아요 0개 제외), 제목 옆 버튼과 펼치는 탭(`likes/TopLiked.tsx`), 항목을 누르면 그 낙서로 이동
- 머리글에서 닉네임을 뺐고 로그인·로그아웃은 오른쪽 위
- 테스트: `LikesIT`(상위 목록 순서·5개·삭제 제외·빈 목록), `LikeLayer.test`, `TopLiked.test`, `doodlePick.test`, `App.test`

## 변경 2 (2026-12-08, 현 요청, D-52)
- 확대율 50%(`LIKE_MIN_SCALE`) 미만에서도 이동 도구로 고른 낙서 하나는 ❤️ 버튼이 보인다. 고르지 않은 낙서는 좋아요가 있어도 50% 미만에서 숨김(그대로)
- 테스트: `LikeLayer.test`
