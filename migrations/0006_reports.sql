-- What players report of a problem met in a game (遇到问题; worker/reports.ts): the account that sent it (only one
-- signed in may; its reports go with it), the game's screen, the kinds picked
-- (a JSON array of src/shared/report.ts's keys), the player's own words, what the page knew then (JSON: ReportFacts),
-- the browser's own name for itself and the country it was sent from; when; and whether it has been dealt with.
CREATE TABLE reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  screen TEXT NOT NULL,
  kinds TEXT NOT NULL,
  text TEXT NOT NULL,
  facts TEXT NOT NULL,
  user_agent TEXT,
  country TEXT,
  created_at INTEGER NOT NULL,
  is_done INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX reports_user ON reports (user_id, created_at);
CREATE INDEX reports_open ON reports (is_done, id);
