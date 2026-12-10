-- 18-anonymous (D-68). A guest has no Google account: no subject, no email. The unique keys stay; MySQL lets
-- many rows hold NULL in them. Existing rows are Google accounts.
ALTER TABLE users
  MODIFY google_sub VARCHAR(64)  NULL,
  MODIFY email      VARCHAR(255) NULL,
  ADD COLUMN kind ENUM('GUEST','GOOGLE') NOT NULL DEFAULT 'GOOGLE' AFTER id;
