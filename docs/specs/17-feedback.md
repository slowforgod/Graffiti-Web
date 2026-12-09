# 17-feedback: "피드백 to 기획자" 버튼과 익명 설문

- **상태**: IN_PROGRESS
- **승인자**: 현 (2026-12-09 요청, 세부 결정은 Claude가 정하고 PR에 적음) / 승인일: 2026-12-09
- **브랜치**: `feat/17-feedback`
- **선행 명세**: 03, 10a

## 1. 왜 (Why)
방문만 하고 낙서를 하지 않는 사람이 많다. 그 이유와 무엇이 있으면 낙서할지를 직접 묻기 위해 캔버스 왼쪽 아래에 "피드백 to 기획자" 버튼을 두고, 누르면 짧은 설문(두 문항, 복수 선택)에 답해 DB에 저장한다. 문항은 앞으로 늘어날 수 있다. 문항·선택지 목록은 D-66과 `API.md` §5.

## 2. 근거 문서
| 종류 | ID | 이 명세와의 관계 (한 줄) |
|---|---|---|
| 결정 | D-66 | 누구나 익명으로, 복수 선택, 보낸 사람은 저장 안 함, 제한값 |
| 결정 | D-63 | 동의 화면 세 항목 그대로(보낸 사람을 저장하지 않으므로), 탈퇴로 지울 것 없음 |
| 결정 | D-54 | 관리자 목록은 `total`까지 전부 읽음 |
| 보안 | SEC-01, SEC-02, SEC-03, SEC-08, SEC-09, SEC-12 | 파라미터 바인딩, 서버 재검증, CSRF, 요청 제한, 글 길이 상한, 텍스트로만 표시 |
| API | `API.md` §5, §4a | `POST /api/feedback`, `GET /api/admin/feedback` |
| DB | `DB.md` §2 | `feedback`, `feedback_choice` (V10) |

## 3. 범위
**포함**
- 왼쪽 아래 버튼(휴대폰에서는 툴바 위), 설문 창(두 문항, 글을 받는 선택지를 고르면 글 상자, 답하고 싶은 문항만), 보내기·감사 안내
- 저장 API, 관리자 "의견" 탭(선택지별 횟수 + 최신순 응답 목록)

**제외 (NOT in scope)**
- 관리자가 응답을 지우기, CSV 내보내기: 요청 없음 → `TODOS.md`
- 같은 사람의 중복 응답 막기: 보낸 사람을 저장하지 않으므로 불가(D-66)

## 4. 현재 상태 (검증된 사실)
`backend/src/main/resources/db/migration`은 V8까지. 의견을 받는 경로 없음.

## 5. 설계
```
FeedbackButton(왼쪽 아래) → 창 → POST /api/feedback { answers: [...] } (공개, CSRF)
  FeedbackController → FeedbackCatalog.checkAll(문항·선택지·글 검증) → 제한(로그인 사용자별 / 비로그인 합쳐서)
  → FeedbackStore.save(feedback 1행 + 답한 문항마다 feedback_answer + 선택지마다 feedback_choice, 한 트랜잭션) ← 201 { id }
관리자 "의견" 탭 → GET /api/admin/feedback(목록 + counts)
```

| 파일 | 역할 |
|---|---|
| `db/migration/V9__feedback.sql` | 테이블 |
| `feedback/FeedbackCatalog.java` | 문항·선택지 id 목록과 검증(순수 로직) |
| `feedback/FeedbackStore.java`, `FeedbackController.java` | 저장·조회, REST |
| `config/SecurityConfig.java` | `POST /api/feedback` 비로그인 허용 |
| `frontend/src/feedback/*` | 문구, API, 버튼·창 |
| `frontend/src/admin/AdminScreen.tsx` | "의견" 탭 |

설정값: `graffiti.feedback.requests-per-second` 2, `graffiti.feedback.other-max-length` 500 (`ARCHITECTURE.md` §6). 클라이언트 `OTHER_MAX_LENGTH`는 같은 값.

## 6. 실패 모드
| 경로 | 실패 상황 | 처리 (사용자에게 보이는 결과) | 테스트 |
|---|---|---|---|
| 보내기 | 선택 없음 / "다른 의견"인데 글 없음 | 보내기 버튼 꺼짐, 서버도 `400` | `FeedbackButton.test`, `FeedbackCatalogTest` |
| 보내기 | 요청 제한 초과 | `429` → "잠시 뒤에 다시 보내 주세요.", 고른 것 유지 | `FeedbackIT`, `FeedbackButton.test` |
| 보내기 | CSRF 쿠키 없음·만료 | `403 CSRF_INVALID` → 서버 문구 | `FeedbackIT` |
| 보내기 | 네트워크·서버 오류 | "보내지 못했어요. 다시 시도해 주세요." | `FeedbackButton.test` |
| 관리자 | 관리자가 아님 | `401`/`403` | `FeedbackIT` |

## 7. 수용 기준
- [x] AC-1: 캔버스 왼쪽 아래에 "피드백 to 기획자" 버튼, 누르면 두 문항과 체크 목록
- [x] AC-2: 각 문항에서 여러 개를 고를 수 있고 한 문항만 답해도 되며, "다른 의견"·"직접 입력"을 고르면 글 상자(500자)가 나오고 글이 있어야 보낼 수 있음
- [x] AC-3: 비로그인·로그인 모두 보낼 수 있고 DB에 문항·선택지·글·로그인 여부·시각만 저장
- [x] AC-4: 관리자 "의견" 탭에서 문항·선택지별 횟수와 제출 목록(최신순)
- [x] 보안: CSRF 없음 403, 잘못된 문항·선택지·글 400, 제한 초과 429, 비관리자 조회 401/403

## 8. 테스트 계획
| 층 | 대상 | 파일 |
|---|---|---|
| 단위 | 검증 | `FeedbackCatalogTest` |
| 통합 | REST + MySQL | `FeedbackIT` |
| 프론트 | 버튼·창, 관리자 탭 | `FeedbackButton.test`, `AdminScreen.test` |

## 9. 구현 에이전트 규칙 (이 명세 전용)
- 문항·선택지를 더할 때 `FeedbackCatalog.QUESTIONS`와 `feedbackApi.ts`를 같은 커밋에서 고친다. 이미 쓴 id를 다른 뜻으로 쓰지 않는다

## 10. 롤백
- 프론트 버튼을 빼면 새 응답이 끊긴다. 테이블은 다른 테이블과 연결이 없어 남겨 둬도 된다
