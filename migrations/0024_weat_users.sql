-- What an admin has laid on a player in Weat (worker/weatSanctions.ts): `kind`: 'ban', let in no more, or 'mute', saying
-- nothing; why, as the player is told; and until when (ms; null: for good).
CREATE TABLE weat_sanctions (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  reason TEXT NOT NULL,
  until INTEGER,
  set_by TEXT NOT NULL,
  set_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, kind)
);
-- The account something was done to, if it was to one: its own part of the log.
ALTER TABLE admin_log ADD COLUMN about TEXT;
CREATE INDEX admin_log_about ON admin_log (about, id);
