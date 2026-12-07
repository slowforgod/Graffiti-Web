-- 14-likes. One row per person who liked a doodle (D-49): the primary key keeps it to one like each.
-- Unliking deletes the row; doodle rows are never deleted (INV-07).
CREATE TABLE doodle_like (
  doodle_id   BIGINT      NOT NULL,
  user_id     BIGINT      NOT NULL,
  created_at  DATETIME(3) NOT NULL,
  PRIMARY KEY (doodle_id, user_id),
  KEY idx_doodle_like_user (user_id, doodle_id),
  CONSTRAINT fk_like_doodle FOREIGN KEY (doodle_id) REFERENCES doodle(id),
  CONSTRAINT fk_like_user   FOREIGN KEY (user_id)   REFERENCES users(id)
) ENGINE=InnoDB;
