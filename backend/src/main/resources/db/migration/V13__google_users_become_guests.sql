-- 18-anonymous §5.5 (D-68, 현 2026-12-10): only admins log in with Google now. Every other Google account becomes
-- a guest: its email and Google subject are deleted for good; its doodles, likes and nickname stay, and a browser
-- still signed in as it keeps drawing as that guest. Admin rows are untouched.

-- Accounts that never agreed to the notice could not post or like: end their sessions, so they come back as
-- visitors, and delete the rows nothing points at.
DELETE FROM SPRING_SESSION
WHERE PRINCIPAL_NAME IN (
  SELECT id_text FROM (
    SELECT CAST(id AS CHAR) AS id_text FROM users WHERE role = 'USER' AND privacy_consented_at IS NULL
  ) unconsented);

DELETE u FROM users u
WHERE u.role = 'USER' AND u.privacy_consented_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM doodle d WHERE d.author_id = u.id)
  AND NOT EXISTS (SELECT 1 FROM doodle_like l WHERE l.user_id = u.id)
  AND NOT EXISTS (SELECT 1 FROM moderation_action a WHERE a.target_user_id = u.id OR a.actor_id = u.id);

UPDATE users
SET kind = 'GUEST', google_sub = NULL, email = NULL
WHERE role = 'USER' AND kind = 'GOOGLE';
