-- Every account starts again (the user's choice, 2026-12-20): an account's id is a UUID, and it has a username, unique
-- on the site (lowercase), beside its name, which any number may share. Its chips at a table are in its seat there.
-- Times are named *_at.
DELETE FROM sessions;
DELETE FROM tickets;
DELETE FROM passkeys;
DELETE FROM google;
DELETE FROM owned;
DELETE FROM stock;
DELETE FROM workshop_ratings;
DELETE FROM workshop_levels;
DELETE FROM reports;
DELETE FROM admins;
DROP TABLE users;
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  chips INTEGER NOT NULL DEFAULT 1000,
  claims INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

-- An account's seat at a card table (worker/seats.ts): one a game, so it may sit at one table of each at once, with the
-- chips it brought there, taken from its own.
CREATE TABLE seats (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game TEXT NOT NULL,
  code TEXT NOT NULL,
  chips INTEGER NOT NULL,
  PRIMARY KEY (user_id, game)
);

ALTER TABLE passkeys RENAME COLUMN created TO created_at;
ALTER TABLE sessions RENAME COLUMN expires TO expires_at;
ALTER TABLE tickets RENAME COLUMN expires TO expires_at;
ALTER TABLE owned RENAME COLUMN bought TO bought_at;
ALTER TABLE workshop_levels RENAME COLUMN created TO created_at;
