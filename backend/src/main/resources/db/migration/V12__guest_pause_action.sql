-- 18-anonymous §5.4: an admin pausing or resuming new guests is an admin action like any other (SEC-14).
ALTER TABLE moderation_action
  MODIFY action ENUM('REJECT','HOLD','APPROVE','MARK_UNCHECKED','DELETE','HIDE','RESTORE','BAN','UNBAN',
                     'PAUSE_GUESTS','RESUME_GUESTS') NOT NULL;
