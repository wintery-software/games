-- What an admin decided of the buildings of Weat's map, on its admin page (worker/weatChecks.ts): one row, all of it as
-- JSON by each one's name (src/weat/mapChecks.ts), and which edit it is. None until the first is decided.
CREATE TABLE weat_checks (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  checks TEXT NOT NULL,
  version INTEGER NOT NULL,
  edited_by TEXT NOT NULL,
  edited_at INTEGER NOT NULL
);

-- (How it is written down: 0032.)
CREATE TRIGGER audit_weat_checks_insert AFTER INSERT ON weat_checks BEGIN INSERT INTO audit_doc VALUES ('building', '{}', NEW.checks); END;
CREATE TRIGGER audit_weat_checks_update AFTER UPDATE ON weat_checks BEGIN INSERT INTO audit_doc VALUES ('building', OLD.checks, NEW.checks); END;
CREATE TRIGGER audit_weat_checks_delete AFTER DELETE ON weat_checks BEGIN INSERT INTO audit_doc VALUES ('building', OLD.checks, '{}'); END;
