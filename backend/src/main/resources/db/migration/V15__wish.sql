-- 19-christmas-wishes (docs/christmas/DB.md §1). Only new tables; the graffiti tables are not changed.
-- A guest's wishes go with their users row (W-13): "이 기기 기록 모두 지우기" deletes it, ON DELETE CASCADE does the rest.
CREATE TABLE wish (
  id          BIGINT       NOT NULL AUTO_INCREMENT,
  user_id     BIGINT       NOT NULL,
  slot        TINYINT      NOT NULL,
  text        VARCHAR(500) NOT NULL,
  status      ENUM('ACTIVE','HIDDEN') NOT NULL DEFAULT 'ACTIVE',
  created_at  DATETIME(3)  NOT NULL,
  updated_at  DATETIME(3)  NOT NULL,
  edited_at   DATETIME(3)  NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_wish_user_slot (user_id, slot),
  KEY ix_wish_status_id (status, id),
  KEY ix_wish_updated (updated_at, id),
  CONSTRAINT fk_wish_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT ck_wish_slot CHECK (slot BETWEEN 1 AND 9)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE wish_action (
  id          BIGINT       NOT NULL AUTO_INCREMENT,
  wish_id     BIGINT       NOT NULL,
  action      ENUM('HIDE','RESTORE') NOT NULL,
  actor_id    BIGINT       NULL,
  created_at  DATETIME(3)  NOT NULL,
  PRIMARY KEY (id),
  KEY ix_wish_action_wish (wish_id, id),
  CONSTRAINT fk_wish_action_wish  FOREIGN KEY (wish_id)  REFERENCES wish(id)  ON DELETE CASCADE,
  CONSTRAINT fk_wish_action_actor FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE wish_keyword_report (
  id           BIGINT      NOT NULL AUTO_INCREMENT,
  as_of        DATETIME(3) NOT NULL,
  total        INT         NOT NULL,
  keywords     JSON        NOT NULL,
  uploaded_by  BIGINT      NULL,
  created_at   DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT fk_wish_report_admin FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
