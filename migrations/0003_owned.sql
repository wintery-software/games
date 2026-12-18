-- What each account has bought with its chips (worker/shop.ts): an item's name, as `<game>/<item>`, and when.
CREATE TABLE owned (
  user_id TEXT NOT NULL REFERENCES users(id),
  item TEXT NOT NULL,
  bought INTEGER NOT NULL,
  PRIMARY KEY (user_id, item)
);
