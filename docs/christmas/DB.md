# 소원 트리 DB

> 소원 테이블입니다. 스키마를 바꾸면 이 문서를 **같은 커밋에서** 고칩니다. 마이그레이션은 기존 Flyway 순서를 잇습니다(`backend/src/main/resources/db/migration/V15__wish.sql`).
> MySQL 8, `utf8mb4`, 시각은 UTC `DATETIME(3)`(낙서장 `docs/DB.md`와 같은 관례). 결정의 이유는 [`DECISIONS.md`](DECISIONS.md)(W-xx).

## 1. 테이블

```sql
-- 소원 한 장. 본인이 지우면 행을 지운다(W-14의 INV-07 예외), 숨기기는 상태만 바꾼다.
CREATE TABLE wish (
  id          BIGINT       NOT NULL AUTO_INCREMENT,
  user_id     BIGINT       NOT NULL,                 -- 쓴 게스트(users.id). 공개 응답에 넣지 않음(SEC-13)
  slot        TINYINT      NOT NULL,                 -- 1..max-per-guest. (user_id, slot) 유일 = 개인 한도(W-05)
  text        VARCHAR(200) NOT NULL,                 -- 앞뒤 공백을 뗀 글. 50자(자소 클러스터), 200 코드 포인트 이하(W-04)
  status      ENUM('ACTIVE','HIDDEN') NOT NULL DEFAULT 'ACTIVE',
  created_at  DATETIME(3)  NOT NULL,
  updated_at  DATETIME(3)  NOT NULL,                 -- 쓰기·고치기·숨기기·복구 때 갱신(관리자 목록 순서)
  edited_at   DATETIME(3)  NULL,                     -- 본인이 마지막으로 고친 시각. NULL이 아니면 "수정됨"
  PRIMARY KEY (id),
  UNIQUE KEY uk_wish_user_slot (user_id, slot),
  KEY ix_wish_status_id (status, id),                -- 트리 목록, 높이 계산
  KEY ix_wish_updated (updated_at, id),              -- 관리자 목록
  CONSTRAINT fk_wish_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT ck_wish_slot CHECK (slot BETWEEN 1 AND 9)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 관리자의 숨기기·복구 기록(W-11, SEC-14의 소원 예외).
CREATE TABLE wish_action (
  id          BIGINT       NOT NULL AUTO_INCREMENT,
  wish_id     BIGINT       NOT NULL,
  action      ENUM('HIDE','RESTORE') NOT NULL,
  actor_id    BIGINT       NULL,                     -- 조치한 관리자. 그 계정이 지워지면 NULL
  created_at  DATETIME(3)  NOT NULL,
  PRIMARY KEY (id),
  KEY ix_wish_action_wish (wish_id, id),
  CONSTRAINT fk_wish_action_wish  FOREIGN KEY (wish_id)  REFERENCES wish(id)  ON DELETE CASCADE,
  CONSTRAINT fk_wish_action_actor FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 올린 키워드 결과. 가장 최근 행을 트리에 보인다. 다시 올리면 새 행(이전 것은 기록으로 남음, W-10).
CREATE TABLE wish_keyword_report (
  id           BIGINT      NOT NULL AUTO_INCREMENT,
  as_of        DATETIME(3) NOT NULL,                 -- 집계 시점(파일의 asOf)
  total        INT         NOT NULL,                 -- 분류한 소원 수
  keywords     JSON        NOT NULL,                 -- 검사를 통과한 [{ "keyword", "count" }], count 내림차순
  uploaded_by  BIGINT      NULL,                     -- 올린 관리자. 그 계정이 지워지면 NULL
  created_at   DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT fk_wish_report_admin FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
```

- `ck_wish_slot`의 9는 DB가 받아들이는 넉넉한 상한일 뿐이다. 실제 한도는 설정값 `graffiti.wish.max-per-guest`(3)이고, 서버는 1~그 값 사이의 빈 칸만 고른다(INV-10의 소원 예외 W-14: 수치는 `WishProperties`에)
- 콜레이션은 `V1__users.sql`과 같은 `utf8mb4_0900_ai_ci`다. 그래서 관리자 검색(`LIKE`)은 대소문자와 악센트를 구분하지 않는다

## 2. 쿼리

모두 파라미터 바인딩(SEC-01).

| 용도 | 쿼리 요지 |
|---|---|
| 트리 목록 | `SELECT id, text FROM wish WHERE status='ACTIVE' ORDER BY id` |
| 높이 | 위 목록의 개수로 계산(W-08). 따로 `COUNT` 하지 않음 |
| 내 소원 | `SELECT id, text, status, slot FROM wish WHERE user_id=? ORDER BY id` |
| 새 소원 | 내 소원에서 비어 있는 가장 작은 `slot`을 골라 `INSERT`. `uk_wish_user_slot` 충돌이면 한 번 다시 읽어 재시도, 빈 칸이 없으면 `WISH_LIMIT_REACHED` (W-05) |
| 고치기 | `UPDATE wish SET text=?, edited_at=?, updated_at=? WHERE id=? AND user_id=? AND status='ACTIVE'` (0행이면 다시 읽어 원인별 에러) |
| 지우기 | `DELETE FROM wish WHERE id=? AND user_id=? AND status='ACTIVE'` (0행이면 원인별 에러) |
| 숨기기 | `UPDATE wish SET status='HIDDEN', updated_at=? WHERE id=? AND status='ACTIVE'` + 같은 트랜잭션에서 `wish_action` INSERT. 0행이면 `STATE_CONFLICT` |
| 복구 | `UPDATE wish SET status='ACTIVE', updated_at=? WHERE id=? AND status='HIDDEN'` + `wish_action` INSERT |
| 관리자 목록 | `WHERE (? IS NULL OR text LIKE CONCAT('%', ?, '%') ESCAPE '\\') ORDER BY updated_at DESC, id DESC LIMIT ? OFFSET ?`. 검색어의 `\`, `%`, `_`는 이스케이프해서 바인딩 |
| 키워드 열람 자격 | `SELECT EXISTS(SELECT 1 FROM wish WHERE user_id=? AND status='ACTIVE')` |
| 최신 키워드 결과 | `SELECT … FROM wish_keyword_report ORDER BY id DESC LIMIT 1` |

## 3. 지우기와 보관

- **본인 지우기**: `wish` 행을 지운다(숨긴 것은 못 지움, W-05). 기록할 `wish_action`이 있었다면 외래 키로 함께 지워진다 — 숨긴 것은 못 지우므로 실제로는 "숨겼다가 복구된" 소원의 기록만 해당한다
- **이 기기 기록 모두 지우기 / 탈퇴**(D-63, D-68): 기존 `JdbcPostStore.deleteAccount`가 `users` 행을 지우면 `fk_wish_user ON DELETE CASCADE`로 그 사람의 소원 전부(숨긴 것 포함)가, `fk_wish_action_wish ON DELETE CASCADE`로 그 소원의 기록이 지워진다(W-13). 관리자 계정이 지워지면 `actor_id`, `uploaded_by`는 NULL
- **키워드 결과**에는 작성자 정보가 없다(키워드와 개수뿐)
- 시즌 뒤 일괄 삭제는 이 명세에 없다(TODOS)

## 4. 되돌리기

`V15`를 되돌리는 마이그레이션은 세 테이블을 지우는 것뿐이다(`wish_keyword_report`, `wish_action`, `wish` 순). 낙서장 테이블에는 컬럼을 더하지 않는다. 운영 데이터가 생긴 뒤에는 지우기 전에 백업(SEC-11)을 확인한다.
