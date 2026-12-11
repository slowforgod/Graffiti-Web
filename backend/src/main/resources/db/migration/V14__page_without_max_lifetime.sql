-- 02 변경 1 (D-69, 현 2026-12-11): pages no longer end after 7 days. Only 6 hours after reaching the threshold.
-- max_lifetime_sec keeps its value on old rows (history) and is NULL on new ones; scheduled_end_at is NULL until
-- the countdown starts.
ALTER TABLE page
  MODIFY max_lifetime_sec INT         NULL,
  MODIFY scheduled_end_at DATETIME(3) NULL;

-- The live page (INV-11: at most one) drops its 7-day end at once, so it does not turn at the old time.
UPDATE page SET scheduled_end_at = NULL WHERE status = 'ACTIVE';
UPDATE page
SET scheduled_end_at = DATE_ADD(countdown_started_at, INTERVAL countdown_duration_sec SECOND)
WHERE status = 'COUNTDOWN';
