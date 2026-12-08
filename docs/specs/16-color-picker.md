# 16-color-picker: 팔레트 밖 자유 색과 불투명도 (Figma식 색 선택기)

- **상태**: IN_PROGRESS
- **승인자**: 현 (2026-12-08 요청, 세부 결정은 Claude가 정하고 PR에 적음) / 승인일: 2026-12-08
- **브랜치**: `feat/16-color-picker`
- **선행 명세**: 05, 06, 07b

## 1. 왜 (Why)
지금은 팔레트 12색(D-07)만 쓸 수 있다. 현이 Figma의 색 선택기(채도·밝기 사각형, 색조 막대, 스포이트, 불투명도 막대)를 그대로 넣어 달라고 했다. 펜과 텍스트 모두 아무 색이나, 반투명으로도 그릴 수 있게 한다.

## 2. 근거 문서
| 종류 | ID | 이 명세와의 관계 (한 줄) |
|---|---|---|
| 결정 | D-58 | 자유 색 `#RRGGBB`/`#RRGGBBAA`, 최소 알파, 검사 그림은 불투명 |
| 결정 | D-07 | 팔레트 12색은 그대로, 정수 `c`도 계속 유효 |
| 불변 조건 | INV-10 | 최소 알파는 `graffiti.doodle.min-color-alpha` 한 곳 |
| 보안 | SEC-02 | 서버가 `c`의 형식·알파를 REST와 STOMP 양쪽에서 재검증 |
| API | `API.md` §1, §3, §6 | config `minColorAlpha`, payload·초안 `c` 규칙 |
| DB | `DB.md` §3 | payload `c`의 두 형태 (스키마 변경 없음) |

## 3. 범위
**포함**
- 툴바 팔레트 끝 "다른 색 고르기" 버튼과 선택기 창(사각형, 색조, 불투명도, 스포이트, 색 코드, 불투명도 %)
- 그림·텍스트 게시(`/api/pages/{id}/doodles`)와 초안 중계(`/app/draft`)의 `c` 검증 확장
- 캔버스·초안·내 낙서 PNG·관리자 미리보기·검사용 그림에서 자유 색 그리기

**제외 (NOT in scope)**
- 최근 쓴 색 목록·색 저장: 요청 없음
- 스포이트가 없는 브라우저(Safari, Firefox, 휴대폰)용 캔버스 스포이트: 브라우저 EyeDropper만 쓴다. 없으면 버튼을 숨긴다
- 커서 색(닉네임 색): 팔레트에서 그대로 고른다

## 4. 현재 상태 (검증된 사실)
- `c`는 정수 팔레트 인덱스만: `DoodleValidator.color`, `DraftRules.points`, `DoodleRenderer.color`
- 프론트는 `palette[c]`로 그린다: `DoodleShape`, `DraftLayer`, `mine/png.ts`, `CanvasScreen`(텍스트 입력 상자)

## 5. 설계
```
툴바 ─ 팔레트 12색 → onColor(인덱스)
     └ ColorPicker → onColor("#RRGGBB[AA]")   (HSV 상태는 선택기 안, 밖에서 팔레트를 고르면 그 색으로 이동)
useDraft.color: number | string → 획 c / 텍스트 c → /app/draft, POST doodles
서버: DoodleColor.check(c, paletteSize, minColorAlpha)
      ├ 정수: 0 ≤ c < 팔레트 크기, 아니면 not_in_palette
      ├ 문자열: ^#[0-9A-F]{6}([0-9A-F]{2})?$, 알파 FF 금지 → not_a_color, 알파 < 최소 → too_transparent
      └ 그 밖의 타입 → not_a_color (소수·큰 수는 not_in_palette)
저장: 받은 값 그대로(정규화 없음). 검사 그림: 자유 색은 알파를 빼고 RGB로
```

| 파일 | 역할 |
|---|---|
| `backend/.../doodle/DoodleColor.java` | 순수 검증과 RGB 읽기 |
| `DoodleValidator`, `DraftRules`, `DraftMessage`, `RealtimeEvents` | `c`를 `Object`로, 검증은 `DoodleColor` |
| `moderation/DoodleRenderer` | 자유 색을 불투명하게 |
| `frontend/src/shared/color.ts` | `DoodleColor` 타입, `cssColor`, HSV 변환, 정식 철자 |
| `frontend/src/ui/ColorPicker.tsx` | 선택기 창 |

- 설정: `graffiti.doodle.min-color-alpha` (기본 26, 1~255), config `minColorAlpha`

## 6. 실패 모드
| 경로 | 실패 상황 | 처리 (사용자에게 보이는 결과) | 테스트 |
|---|---|---|---|
| 게시 | 소문자·3자리·`FF` 알파·이름 색 | 400 `VALIDATION_FAILED` `c`/`not_a_color` | `DoodleValidatorTest`, `PublishIT` |
| 게시 | 알파 26 미만 | 400 `c`/`too_transparent` | `DoodleValidatorTest` |
| 초안 | 잘못된 색 | `/user/queue/errors` `VALIDATION_FAILED`, 중계 없음 | `DraftRulesTest`, `RealtimeIT` |
| 검사 | 자유 색 그림 | 불투명 RGB로 그림 | `DoodleRendererTest` |
| 화면 | 알 수 없는 `c` | 팔레트 첫 색으로 그림 | `color.test.ts` |
| 화면 | EyeDropper 없음·취소 | 버튼 숨김 / 색 그대로 | `ColorPicker.test.tsx` |

## 7. 수용 기준
- [x] AC-1: 팔레트 정수 `c`는 예전처럼 게시·중계된다
- [x] AC-2: `#12AB9F`, `#12AB9F80`은 그대로 저장되고 초안으로 그대로 중계된다
- [x] AC-3 (SEC-02): 규칙 밖의 `c`는 REST와 STOMP 모두 거절된다
- [x] AC-4: 선택기의 사각형·색조·불투명도·색 코드·스포이트가 `onColor`에 정식 철자를 넘기고, 불투명도는 최소값 아래로 내려가지 않는다
- [x] AC-5 (INV-10): 최소 알파는 설정에서 오고, 범위 밖이면 시작이 실패한다

## 8. 테스트 계획
| 층 | 대상 | 파일 |
|---|---|---|
| 단위 | 색 검증, 렌더러 | `DoodleValidatorTest`, `DraftRulesTest`, `DoodleRendererTest`, `GraffitiPropertiesTest` |
| 통합 | 게시 저장, 초안 중계, config | `PublishIT`, `RealtimeIT`, `CanvasReadIT` |
| 프론트 | 색 변환, 선택기, 툴바 | `color.test.ts`, `ColorPicker.test.tsx`, `Toolbar.test.tsx` |
| QA | 데스크톱 Chrome에서 스포이트, 휴대폰 폭에서 창 위치 | 브라우저 확인 |

## 9. 구현 에이전트 규칙 (이 명세 전용)
- 서버는 `c`를 정규화하지 않는다. 철자가 하나뿐이라 받은 값을 그대로 저장한다

## 10. 롤백
마이그레이션 없음. 코드를 되돌리면 이미 저장된 자유 색 낙서는 예전 프론트에서 팔레트 첫 색(검정)으로 보이고, 예전 검사 렌더러는 그 그림을 그리지 못해 ML 검사가 오류로 남는다. 되돌리기 전에 자유 색 낙서가 있는지 `JSON_SEARCH(payload, 'one', '#%')`로 확인한다.

---

## 리뷰 기록 (/gf-review가 추가)

## QA 기록 (/gf-qa가 추가)
- 2026-12-08 · 로컬 미리보기(Chrome, 1100px·390px): 창이 툴바 위로 열리고 휴대폰 폭에서 화면 안에 들어옴, 스포이트 버튼 보임
