-- D-65. A banned user who withdraws (D-63) leaves only this row: the SHA-256 of their Google subject, so the same
-- Google account comes back banned. No email, nickname or doodle; nothing else links it to a person.
CREATE TABLE banned_account (
  sub_hash    CHAR(64)     NOT NULL,
  banned_at   DATETIME(3)  NOT NULL,
  ban_reason  VARCHAR(500) NULL,
  PRIMARY KEY (sub_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
