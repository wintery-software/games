-- When the account last chose its username (worker/auth.ts): it may choose again USERNAME_DAYS after. Null: never, so
-- the first choice is free.
ALTER TABLE users ADD COLUMN username_changed_at INTEGER;
