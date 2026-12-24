-- The numbers the functions of Weat go by, as edited on its admin page (worker/weatFunctions.ts): one row, what is not as
-- it is in the code as JSON, and which edit it is. None until they are first edited (src/weat/numbers.ts).
CREATE TABLE weat_functions (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  functions TEXT NOT NULL,
  version INTEGER NOT NULL,
  edited_by TEXT NOT NULL,
  edited_at INTEGER NOT NULL
);
