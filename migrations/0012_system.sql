-- The site's own account (worker/system.ts): what is done with no person at it is done as `system`. It has no way to
-- sign in, and never gets one. And what admins and it have done, one row each (worker/adminLog.ts): who, what (a key of
-- src/shared/adminLog.ts's), to what (in words, as it was then), and how it went: 'ok', or why not; null: begun, and not
-- known to be done. `run`: the name of one doing of an automatic task, so that asked for again it is not done again.
-- (No foreign key: what an account did stays when the account does not.)
INSERT INTO users (id, username, name, chips, created_at) VALUES ('5f0c1e52-7d3a-4b8e-9c46-2a1d8e6b7f30', 'system', '系统', 0, 1798070400000);

CREATE TABLE admin_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  task TEXT NOT NULL,
  detail TEXT NOT NULL,
  result TEXT,
  run TEXT UNIQUE,
  created_at INTEGER NOT NULL
);
