-- What each account has bought with its chips and not used yet, used up one at a time (worker/shop.ts): an item's
-- name, as `<game>/<item>`, and how many are left.
CREATE TABLE stock (
  user_id TEXT NOT NULL REFERENCES users(id),
  item TEXT NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (user_id, item)
);
