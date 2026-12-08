-- 15-edit-doodle (D-57). An edited drawing is a new row; the old one turns DELETED and points at it.
ALTER TABLE doodle
  ADD COLUMN replaced_by BIGINT NULL AFTER removed_by,
  ADD CONSTRAINT fk_doodle_replaced_by FOREIGN KEY (replaced_by) REFERENCES doodle(id);
