-- The accounts whose player has another on Weat (worker/peer.ts). One begun here from Weat has the same id, and no row.
CREATE TABLE account_peers (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  -- The same player's account there.
  peer_id TEXT NOT NULL UNIQUE,
  joined_at INTEGER NOT NULL
);
