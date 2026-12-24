-- The guns' numbers in Weat, as edited on its admin page (worker/weatGuns.ts): one row, what is not as it is in the code
-- as JSON, and which edit it is. None until they are first edited (src/weat/gunEdits.ts).
CREATE TABLE weat_guns (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  guns TEXT NOT NULL,
  version INTEGER NOT NULL,
  edited_by TEXT NOT NULL,
  edited_at INTEGER NOT NULL
);
