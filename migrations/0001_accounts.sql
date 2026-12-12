-- Accounts: everyone signs in, with a passkey or with Google. Each account holds its chips (the
-- card room's wallet), and the table it sits at while it does (see worker/cards.ts).
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  chips INTEGER NOT NULL DEFAULT 1000,
  -- The blackjack table the account's chips are at, if any.
  at TEXT,
  created INTEGER NOT NULL
);

CREATE TABLE passkeys (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  public_key TEXT NOT NULL,
  counter INTEGER NOT NULL,
  transports TEXT,
  created INTEGER NOT NULL
);
CREATE INDEX passkeys_user ON passkeys(user_id);

CREATE TABLE google (
  sub TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE
);

-- A signed-in browser: the SHA-256 of its cookie's token.
CREATE TABLE sessions (
  hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

-- A sign-in under way: a passkey's challenge, or Google's state and PKCE verifier.
CREATE TABLE tickets (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  challenge TEXT NOT NULL,
  data TEXT NOT NULL,
  expires INTEGER NOT NULL
);
