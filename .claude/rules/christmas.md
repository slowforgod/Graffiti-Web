---
paths:
  - "backend/src/main/java/kr/ac/khu/graffiti/wish/**"
  - "backend/src/test/java/kr/ac/khu/graffiti/wish/**"
  - "frontend/src/christmas/**"
  - "docs/christmas/**"
---

# 크리스마스 소원 트리 작업 규칙

**우선순위**: 소원 작업에서는 이 파일이 루트 `CLAUDE.md`와 gf 스킬보다 우선한다. 루트 `CLAUDE.md`에도 같은 말이 있다.

## 처음 읽을 문서
1. 이 파일
2. `docs/specs/19-christmas-wishes.md` (구조와 흐름의 원본)
3. `docs/christmas/`에서 작업과 관련된 것만: `DECISIONS.md`(W-xx), `API.md`(API, 에러 코드, 파일 형식), `DB.md`(테이블)

- 공통 문서 `docs/SECURITY.md`, `docs/PIPELINE.md`는 관련 항목만 읽는다
- 낙서장 문서(`docs/DECISIONS.md`, `ARCHITECTURE.md`, `API.md`, `DB.md`, 다른 명세)는 통째로 읽지 않는다. 소원이 가져다 쓰는 기능이 있을 때만 번호나 제목으로 검색해 그 항목만 읽는다. 시작할 때 볼 결정은 D-22, D-23, D-63, D-65, D-68
- 낙서장 코드도 소원이 가져다 쓰거나 고쳐야 하는 부분만 읽는다

## 폴더와 이름
- 백엔드 `backend/src/main/java/kr/ac/khu/graffiti/wish/`, 프론트 `frontend/src/christmas/`(관리자 `admin/`, 이미지 `assets/`). 테스트도 같은 구조
- API는 `/api/wishes`, `/api/admin/wishes` 아래, 테이블은 `wish`로 시작, 설정값은 `graffiti.wish` 아래(`WishProperties`)
- 게스트, Turnstile, 관리자 로그인, 오류 처리, API 클라이언트는 **복사하지 말고** 기존 코드를 import한다
- 낙서장 코드(`doodle`, `page`, `canvas` 등)가 소원 코드를 참조하면 안 된다
- 기존 파일은 19번 명세 §5.4 표에 있는 것만 고친다
- 소원 폴더 밖에 새로 만들 수 있는 것: DB 마이그레이션, 문서, 규칙 파일. 그 밖은 이유를 말하고 먼저 묻는다
- 임시 파일, 화면 캡처, 내려받은 소원 파일은 커밋하지 않는다

## 문서 갱신 위치
- 소원 API·에러 코드 → `docs/christmas/API.md`, 테이블 → `docs/christmas/DB.md`, 결정 → `docs/christmas/DECISIONS.md`(W-xx), 구조와 흐름 → 19번 명세
- 같은 내용을 두 문서에 복사하지 않고 링크나 번호로 가리킨다
- gf 스킬이나 루트 `CLAUDE.md`가 낙서장 문서를 읽거나 갱신하라고 해도 소원 작업에서는 위를 따른다
- 낙서장 문서는 소원 때문에 낙서장 동작이 실제로 바뀌는 부분(주소 이동, 게스트 기록 삭제 범위)만 고친다

## 적용하지 않는 낙서장 규칙
- 루트 `CLAUDE.md` §3 범위(MVP 목록)와 §4 불변 조건은 소원에 그대로 적용하지 않는다. 소원의 범위는 19번 명세 §3, 예외는 `docs/christmas/DECISIONS.md` W-14
- 루트 `CLAUDE.md` §6-11의 문서 갱신 위치 대신 위 "문서 갱신 위치"를 따른다

## 그대로 적용하는 것
- 보안 규칙(SEC-xx, W-14의 예외만 빼고), 테스트 먼저·Gate Integrity·Honest Work(§6-6·7·9), 커밋 규칙(§6-10), 코드 규칙(§7: `Clock`, 영어 코드, 한국어 문구, 외부 호출 타임아웃)
- 머지: 19번 명세는 현의 승인 전에는 구현하지 않고, 명세 PR도 승인 전에는 머지하지 않는다
