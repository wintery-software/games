-- How far the prices of Weat's food (weat_economy) have followed the real ones (src/weat/market.ts, worker/weatMarket.ts):
-- for each thing, the month and the level of the index its price was last changed by, and a later one it is still to be.
-- A thing has its row from when it is first asked for. `read_at`: when the index was last asked for.
CREATE TABLE weat_market (
  item TEXT PRIMARY KEY,
  series TEXT NOT NULL,
  month TEXT NOT NULL,
  level REAL NOT NULL CHECK (level > 0),
  next_month TEXT,
  next_level REAL CHECK (next_level > 0),
  read_at INTEGER NOT NULL
);
