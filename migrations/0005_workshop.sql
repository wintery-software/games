-- anycube's workshop: the levels players have published (worker/workshop.ts). Each is its maker's draft, by the
-- draft's id in their browser (published again, it is replaced); its name, world and level (the Level as JSON); the
-- moves its maker won it in; how often it was begun and won; when it was first published.
CREATE TABLE workshop_levels (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  draft_id TEXT NOT NULL,
  name TEXT NOT NULL,
  world INTEGER NOT NULL,
  level TEXT NOT NULL,
  fewest INTEGER NOT NULL,
  plays INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL,
  UNIQUE (user_id, draft_id)
);
CREATE INDEX workshop_levels_created ON workshop_levels (created);
CREATE INDEX workshop_levels_plays ON workshop_levels (plays);
