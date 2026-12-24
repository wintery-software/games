-- What went wrong with no one told, and its repair by the site itself, at night (src/weat/repairs.ts, worker/weatRepairs.ts).

-- The errors of the pages and of the server that nothing caught (worker/errors.ts), an hour's of a kind as one row, with
-- nothing of who met them (src/shared/errors.ts). `id`: by what it is known again. Kept for some weeks. The world's own
-- stalls and errors it keeps itself (worker/weatMeter.ts).
CREATE TABLE errors (
  hour INTEGER NOT NULL,
  id TEXT NOT NULL,
  side TEXT NOT NULL,
  place TEXT NOT NULL,
  text TEXT NOT NULL,
  stack TEXT NOT NULL,
  version TEXT,
  n INTEGER NOT NULL,
  first_at INTEGER NOT NULL,
  last_at INTEGER NOT NULL,
  PRIMARY KEY (hour, id)
) WITHOUT ROWID;

-- Whether it runs by itself, and what it may cost a day (USD): null, as by default (src/weat/repairs.json). `since`: from
-- when on a night that was missed is made up for. `asked_at`: an admin wants it now. `seen_at`: the script last asked.
CREATE TABLE weat_repair_plan (id INTEGER PRIMARY KEY CHECK (id = 1), is_on INTEGER, usd_a_day INTEGER, since INTEGER NOT NULL, asked_at INTEGER, seen_at INTEGER);
INSERT INTO weat_repair_plan (id, since) VALUES (1, unixepoch() * 1000);

-- Each time it ran: how many kinds of trouble there were, what it cost, and what went wrong with it.
CREATE TABLE weat_repair_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  is_asked INTEGER NOT NULL,
  begun_at INTEGER NOT NULL,
  ended_at INTEGER,
  found INTEGER NOT NULL,
  usd REAL NOT NULL DEFAULT 0,
  told TEXT
);

-- Each kind of trouble, of which one row at a time is not over. `facts`, `checks`, `files`: JSON. `diff`, `rev`: the change, and
-- its commit on the machine it was made on. `run`: the last that took it up.
CREATE TABLE weat_repairs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  issue TEXT NOT NULL,
  title TEXT NOT NULL,
  facts TEXT NOT NULL,
  state TEXT NOT NULL,
  cause TEXT,
  change TEXT,
  told TEXT,
  files TEXT,
  diff TEXT,
  checks TEXT,
  rev TEXT,
  run INTEGER REFERENCES weat_repair_runs (id),
  usd REAL NOT NULL DEFAULT 0,
  added_at INTEGER NOT NULL,
  changed_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX weat_repair_open ON weat_repairs (issue) WHERE state <> 'live';

CREATE TRIGGER audit_weat_repair_plan_update AFTER UPDATE ON weat_repair_plan BEGIN
  INSERT INTO audit (action, type, object, attribute, before, after)
  SELECT iif(now IS NULL, 'restore', 'update'), 'repair', '', attribute, COALESCE(was, preset), COALESCE(now, preset)
  FROM (
    SELECT 'isOn' AS attribute, OLD.is_on AS was, NEW.is_on AS now, (SELECT defaults ->> '$.isOn' FROM audit_now) AS preset
    UNION ALL SELECT 'usdADay', OLD.usd_a_day, NEW.usd_a_day, (SELECT defaults ->> '$.usdADay' FROM audit_now)
  )
  WHERE was IS NOT now;
  INSERT INTO audit (action, type, object, attribute, before, after) SELECT 'run', 'repair', '', 'run', NULL, 1 WHERE NEW.asked_at > COALESCE(OLD.asked_at, 0);
END;
CREATE TRIGGER audit_weat_repair_runs_insert AFTER INSERT ON weat_repair_runs BEGIN
  INSERT INTO audit (action, type, object, attribute, before, after) VALUES ('run', 'repair', '', 'found', NULL, NEW.found);
END;
CREATE TRIGGER audit_weat_repair_runs_update AFTER UPDATE ON weat_repair_runs WHEN NEW.ended_at IS NOT OLD.ended_at BEGIN
  INSERT INTO audit (action, type, object, attribute, before, after) VALUES ('run', 'repair', '', 'usd', NULL, NEW.usd), ('run', 'repair', '', 'told', NULL, NEW.told);
END;
CREATE TRIGGER audit_weat_repairs_insert AFTER INSERT ON weat_repairs BEGIN
  INSERT INTO audit (type, object, attribute, before, after) VALUES ('repair', NEW.title, 'state', NULL, NEW.state), ('repair', NEW.title, 'told', NULL, NEW.told);
END;
CREATE TRIGGER audit_weat_repairs_update AFTER UPDATE ON weat_repairs BEGIN
  INSERT INTO audit (type, object, attribute, before, after) VALUES
    ('repair', NEW.title, 'state', OLD.state, NEW.state), ('repair', NEW.title, 'cause', OLD.cause, NEW.cause), ('repair', NEW.title, 'change', OLD.change, NEW.change),
    ('repair', NEW.title, 'told', OLD.told, NEW.told), ('repair', NEW.title, 'files', OLD.files, NEW.files), ('repair', NEW.title, 'checks', OLD.checks, NEW.checks),
    ('repair', NEW.title, 'rev', OLD.rev, NEW.rev), ('repair', NEW.title, 'usd', OLD.usd, NEW.usd);
END;
CREATE TRIGGER audit_weat_repairs_delete AFTER DELETE ON weat_repairs BEGIN
  INSERT INTO audit (type, object, attribute, before, after) VALUES ('repair', OLD.title, 'state', OLD.state, NULL);
END;
