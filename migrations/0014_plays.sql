-- The time players play each game (worker/plays.ts), kept until the account service has it: a row each time played.
CREATE TABLE plays (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  -- As the account service names it (src/shared/catalog.ts).
  game TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  -- Up to when `played_ms` is counted.
  last_active_at INTEGER NOT NULL,
  played_ms INTEGER NOT NULL DEFAULT 0,
  -- Whether this server saw it played, or a page said so.
  is_verified INTEGER NOT NULL,
  -- `last_active_at` as the account service last had it; null: it has none of it.
  reported_at INTEGER
);
CREATE INDEX plays_of_player ON plays (user_id, game, last_active_at);
