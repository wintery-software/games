-- A browser signed in through the account service (worker/accounts.ts): when it was last asked whether it still is. Null: one this site signed in by itself.
ALTER TABLE sessions ADD COLUMN checked_at INTEGER;
