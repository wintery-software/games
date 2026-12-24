-- What of Weat is to be made anew by hand (src/weat/assets.ts, worker/weatAssets.ts): each task, of which one at a time is
-- open for an asset; its pictures, before and after; and whether tasks are made by themselves, how many in 24 hours, and
-- when each was begun. Off, until an admin turns it on.
CREATE TABLE weat_asset_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asset TEXT NOT NULL,
  wish TEXT NOT NULL,
  cause TEXT,
  state TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '[]',
  told TEXT,
  rev TEXT,
  added_by TEXT NOT NULL,
  added_at INTEGER NOT NULL,
  changed_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX weat_asset_open ON weat_asset_tasks (asset) WHERE state NOT IN ('replaced', 'cancelled');
CREATE TABLE weat_asset_pictures (
  task INTEGER NOT NULL REFERENCES weat_asset_tasks (id),
  side TEXT NOT NULL,
  body BLOB NOT NULL,
  PRIMARY KEY (task, side)
);
CREATE TABLE weat_asset_making (id INTEGER PRIMARY KEY CHECK (id = 1), is_on INTEGER NOT NULL, a_day INTEGER NOT NULL, seen_at INTEGER);
INSERT INTO weat_asset_making (id, is_on, a_day) VALUES (1, 0, 3);
CREATE TABLE weat_asset_runs (task INTEGER NOT NULL, begun_at INTEGER NOT NULL);

-- The other businesses that may be given a name (src/weat/shopNames.ts, NAMED), beside the shops.
INSERT INTO weat_shops (id) VALUES ('costco'), ('mcdonalds'), ('fiorillos'), ('cramers'), ('bank'), ('orlo'), ('alba');
