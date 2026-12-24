-- Who is friends with whom on the site (worker/friends.ts): one row for each two accounts, whichever of them asked, so that two
-- who ask each other at once are friends, never asked twice. `since` (ms): from when they are; null: `asked_by` has asked, and
-- the other has not answered yet.
CREATE TABLE friends (
  low_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  high_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  asked_by TEXT NOT NULL,
  asked_at INTEGER NOT NULL,
  since INTEGER,
  PRIMARY KEY (low_id, high_id),
  CHECK (low_id < high_id),
  CHECK (asked_by IN (low_id, high_id))
);
CREATE INDEX friends_high ON friends (high_id);
