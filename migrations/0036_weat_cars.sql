-- What the cars of Weat are called, as edited on its admin page (worker/weatCars.ts): one row, what is not as
-- src/weat/carNames.json has it as JSON by the kind of car, and which edit it is. None until the first edit.
CREATE TABLE weat_cars (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  cars TEXT NOT NULL,
  version INTEGER NOT NULL,
  edited_by TEXT NOT NULL,
  edited_at INTEGER NOT NULL
);

-- (How it is written down: 0032.)
CREATE TRIGGER audit_weat_cars_insert AFTER INSERT ON weat_cars BEGIN INSERT INTO audit_doc VALUES ('car', '{}', NEW.cars); END;
CREATE TRIGGER audit_weat_cars_update AFTER UPDATE ON weat_cars BEGIN INSERT INTO audit_doc VALUES ('car', OLD.cars, NEW.cars); END;
CREATE TRIGGER audit_weat_cars_delete AFTER DELETE ON weat_cars BEGIN INSERT INTO audit_doc VALUES ('car', OLD.cars, '{}'); END;
