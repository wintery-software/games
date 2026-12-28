-- When `users.formats` was chosen, for the latest choice on any site to hold (worker/accounts.ts). 0: before this was kept; null: never.
ALTER TABLE users ADD COLUMN formats_changed_at INTEGER;
UPDATE users SET formats_changed_at = 0 WHERE formats IS NOT NULL;
