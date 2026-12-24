-- What an admin decided of the buildings of Weat's map, on its admin page (worker/weatChecks.ts): one row, all of it as
-- JSON by each one's name (src/weat/mapChecks.ts), and which edit it is. None until the first is decided.
CREATE TABLE weat_checks (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  checks TEXT NOT NULL,
  version INTEGER NOT NULL,
  edited_by TEXT NOT NULL,
  edited_at INTEGER NOT NULL
);
