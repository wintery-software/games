-- The survival guide's lines in Weat, as edited on its admin page (worker/weatTips.ts): one row, the whole list as
-- JSON, and which edit it is. None until it is first edited: the page's own list is told (src/weat/tips.ts).
CREATE TABLE weat_tips (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  tips TEXT NOT NULL,
  version INTEGER NOT NULL,
  edited_by TEXT NOT NULL,
  edited_at INTEGER NOT NULL
);
