# 15-edit-doodle: 내가 게시한 그림 다시 고치기

- **상태**: IN_PROGRESS
- **승인자**: 현 (2026-12-08 요청, 결정은 Claude가 정하고 PR에 적음) / 승인일: 2026-12-08
- **브랜치**: `feat/15-edit-doodle`
- **선행 명세**: 05, 06, 07, 08, 14

## 1. 왜 (Why)
게시한 그림을 조금만 바꾸고 싶어도 지우고 처음부터 다시 그려야 했다. 현이 "본인이 그린 그림은 등록하고나서도 다시 수정할 수 있게" 요청했다. 작성자가 자기 그림을 초안으로 다시 불러와 고친 뒤 ✓로 바꿔 끼운다.

## 2. 근거 문서
| 종류 | ID | 이 명세와의 관계 (한 줄) |
|---|---|---|
| 결정 | D-57 | 이 기능의 결정 전체 (새 행으로 바꿔 끼움, 재검사, 쿨다운, 좋아요) |
| 결정 | D-11, D-13 | 게시된 doodle은 통째로만 삭제 → 그림은 바꿔 끼우기로 고칠 수 있게 바뀜 |
| 결정 | D-42, D-46, D-48 | 고친 그림도 새 게시와 같은 검사·그림 상한(512, D-62부터 1,024) |
| 결정 | D-49 | 좋아요는 원래 행에 남고 새 낙서는 0개 |
| 불변 조건 | INV-01, INV-02 | 바꿔 끼우기는 큐 안 한 트랜잭션, 행 읽기·칸 계산·검사는 큐 밖 |
| 불변 조건 | INV-03 | 고친 그림이 커서 70%를 넘으면 카운트다운 시작, 줄어도 멈추지 않음 |
| 불변 조건 | INV-04 | 현재 페이지의 그림만 (`PAGE_ENDED`) |
| 불변 조건 | INV-05 | PASSED/UNCHECKED일 때만 바꿔 끼움 |
| 불변 조건 | INV-07 | 원래 행은 `DELETED` + `replaced_by`, 지우지 않음 |
| 불변 조건 | INV-08 | 수정도 게시 한 번으로 쿨다운 소모 |
| 불변 조건 | INV-12 | 칸은 새 것 +1, 원래 것 −1. DB의 PUBLISHED만으로 다시 계산 가능 |
| 보안 | SEC-02, SEC-03, SEC-07, SEC-08, SEC-15 | 작성자는 세션에서만, CSRF, 변경 요청 사용자당 10/s, 크기 2MB, 차단 확인 |
| API | `API.md` §3 | `PUT /api/pages/{pageId}/doodles/{doodleId}` |
| DB | `DB.md` §2 | `doodle.replaced_by` (V8) |

## 3. 범위
**포함**
- 서버: `PUT /api/pages/{pageId}/doodles/{doodleId}`, `ReplaceDoodle` 큐 명령, `doodle.replaced_by`(V8)
- 화면: "내 낙서"에서 그림 하나를 고르고 연필 버튼(고른 그림 고치기) → 패널이 닫히고 펜이 골라지며 그 그림이 그림 초안이 됨(원래 그림은 내 화면에서만 감춤) → ✓면 바꿔 끼움, ✗면 원래 그림이 다시 보임

**제외 (NOT in scope)**
- 텍스트 수정: 요청이 "그림"이고, 텍스트 초안 불러오기·욕설 축소(D-43)와의 관계를 따로 정해야 함 (TODOS.md)
- 수정 기록 보기·되돌리기: 원래 행은 남지만 화면은 만들지 않음
- 다른 사람에게 "수정 중" 표시: 원래 그림은 그대로 보이고 초안은 여느 초안처럼 반투명하게 보임(D-11)
- 끝난 페이지의 그림: 끝난 페이지는 보지 않음(D-17)

## 4. 현재 상태 (검증된 사실)
- 게시: `doodle/PublishService.java`(예약 → 검사 → `PublishDoodle`/`WithholdDoodle`), `doodle/DoodleController.java`
- 내 낙서 삭제: `doodle/MyDoodleService.java`(큐 밖 확인 + `StoredFootprint`) → `PageCommand.RemoveDoodles`
- 화면: `ui/MyDoodlesPanel.tsx`(고르기·PNG·지우기), `tools/useDraft.ts`(그림 초안, 중계, 되돌리기)

## 5. 설계
```
[화면] 내 낙서 → 그림 하나 고름 → 연필 ─ loadDoodles(청크 조회) ─ TEXT면 안내
                                         └ DRAWING → useDraft.beginEdit(id, strokes): 펜, 중계 points, 원래 그림 감춤
       ✓ ─ PUT /api/pages/{p}/doodles/{id} (본문은 게시와 같음)

[요청 스레드] 크기 → 현재 페이지 → 본문 검증(그림만) → 원래 행 확인(404/403/409/400) + 원래 칸 계산
[큐]          ReservePost (쿨다운·차단)
[큐 밖]       moderate()  ─ REJECTED/HELD ─→ [큐] WithholdDoodle (원래 그림 그대로)
                          └ PASSED/UNCHECKED → [큐] ReplaceDoodle:
                               tx { INSERT 새 행 PUBLISHED
                                    UPDATE 원래 행 → DELETED, replaced_by (0행이면 STATE_CONFLICT → 롤백, 쿨다운 반환)
                                    (70% 넘으면) startCountdown }
                               메모리 칸: 새 것 +1 → 원래 것 −1
                               이벤트: DoodlePublished(새) → DoodleRemoved(원래) → OccupancyChanged
```

| 파일 | 역할 |
|---|---|
| `page/PageCommand.java` | `ReplaceDoodle` |
| `page/PageCommandHandler.java` | `replace()`: 한 트랜잭션, 칸 교체, 이벤트 |
| `page/PostStore.java`, `doodle/JdbcPostStore.java` | `replaceOwn()` |
| `doodle/MyDoodleService.java` | `editable()`: 원래 행 확인 + `Removal` |
| `doodle/PublishService.java` | `replace()`: 게시와 같은 예약·검사, 통과면 `ReplaceDoodle` |
| `doodle/DoodleController.java` | `PUT` |
| `db/migration/V8__doodle_replaced_by.sql` | `replaced_by` + FK |
| `frontend/src/tools/useDraft.ts` | `editing`, `beginEdit()` |
| `frontend/src/tools/publish.ts` | `replaceDoodle()` |
| `frontend/src/mine/useMyDoodles.ts`, `ui/MyDoodlesPanel.tsx` | 연필 버튼, 불러오기 |
| `frontend/src/canvas/CanvasScreen.tsx` | 고치는 동안 원래 그림 감춤, ✓면 PUT 후 원래 그림 치움 |

설정값 추가 없음.

## 6. 실패 모드
| 경로 | 실패 상황 | 처리 (사용자에게 보이는 결과) | 테스트 |
|---|---|---|---|
| 검사 | 고친 그림이 거부됨 | `422`, 안내 문구, 초안 남음, 원래 그림 그대로 | `EditDoodleIT.aRejectedEditLeavesTheDrawingAsItWas` |
| 검사 | 보류(키 없음) | `202`, "고친 그림은 검토 후 게시돼요…", 원래 그림 그대로 | `EditDoodleIT.aHeldEditLeavesTheDrawingAsItWas` |
| 큐 | 검사 중 원래 그림을 다른 탭에서 지움 | `409 STATE_CONFLICT`, 새 행도 롤백, 쿨다운 반환 | `EditDoodleIT.aDrawingDeletedDuringTheCheckRefusesTheEditAndGivesThePostBack` |
| 요청 | 남의 그림·텍스트·끝난 페이지·차단 | `403`/`400`/`409`/`403` | `EditDoodleIT` 거절 테스트들 |
| 쿨다운 | 쿨다운 중 수정 | `429 COOLDOWN`, 원래 그림 그대로 | `EditDoodleIT.anEditTakesAPostLikeANewOne` |
| 화면 | 초안이 열린 채 연필 | "그리던 초안을 먼저 게시하거나 취소해 주세요." | `useDraft.test` (두 번째 beginEdit 거절) |
| 화면 | 그림 상한 넘는 예전 그림(D-62 뒤로는 DB 상한과 같아 생기지 않음) | "가로세로 {maxDrawingBbox}px보다 큰 예전 그림은 고칠 수 없어요." | `useDraft.test` |
| 화면 | ✗로 취소 | 원래 그림이 다시 보임 | `CanvasScreen.test` |

## 7. 수용 기준 (테스트 가능하게)
- [x] AC-1: 내 그림을 고쳐 ✓하면 새 id의 낙서가 게시되고, 원래 행은 `DELETED`·`removed_by`=나·`replaced_by`=새 id, 청크 조회·내 낙서 목록에는 새 것만 있다
- [x] AC-2: 보는 사람은 `doodle:published`(새 것, 새 청크들) 다음 `doodle:removed`(원래 것, 원래 청크들)를 받는다. 점유 칸은 새 그림만 있을 때와 같다
- [x] AC-3: 거부·보류되면 원래 그림은 그대로이고 이벤트가 없다. 거부는 쿨다운을 쓴다
- [x] AC-4: 쿨다운 중이면 `429`, 원래 그림 그대로
- [x] AC-5: 좋아요는 원래 행에 남고 새 낙서는 0개
- [x] AC-6: 화면에서 그림 하나를 골라 연필을 누르면 초안이 되고 원래 그림은 감춰지며, ✓면 `PUT` 후 새 것만, ✗면 원래 것이 다시 보인다
- [x] 보안: CSRF 없음 `403`, 비로그인 `401`, 남의 그림 `403`, 차단 `403 BANNED`, 알 수 없는 필드 `400`

## 8. 테스트 계획
| 층 | 대상 | 파일 |
|---|---|---|
| 통합 | REST + MySQL, 이벤트, 점유 칸 | `backend/src/test/java/kr/ac/khu/graffiti/doodle/EditDoodleIT.java` |
| 단위 | `beginEdit`, `replaceDoodle` | `frontend/src/tools/useDraft.test.ts`, `frontend/src/tools/publish.test.ts` |
| 화면 | 내 낙서 → 고치기 → ✓/✗, 텍스트 안내 | `frontend/src/canvas/CanvasScreen.test.tsx` |
| QA 시나리오 | 두 브라우저: A가 고치는 동안 B는 원래 그림 + 반투명 초안, ✓ 뒤 B에서 바뀐 그림만 | 배포 후 확인 |

## 9. 구현 에이전트 규칙 (이 명세 전용)
- 원래 행을 UPDATE로 고치지 않는다(payload를 덮어쓰지 않음). 새 행 + `replaced_by`
- 칸은 새 것 +1을 먼저 적용한다(겹친 칸의 0→1 깜빡임 방지)

## 10. 롤백
코드를 되돌리면 `PUT`이 없어진다. V8은 NULL 허용 열과 FK 하나라 남겨 두어도 기존 코드가 동작한다(되돌릴 때 열을 지우지 않는다). 이미 바꿔 끼운 그림은 새 행이 PUBLISHED, 원래 행이 DELETED로 남아 그대로 보인다.

---

## 리뷰 기록 (/gf-review가 추가)

## QA 기록 (/gf-qa가 추가)

## 보안 감사 기록 (/gf-security가 추가, 해당 시)

## 배포 기록 (/gf-deploy-check가 추가)
