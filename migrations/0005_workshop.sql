-- anycube's workshop: the levels players have published (worker/workshop.ts). Each is its maker's draft, by the
-- draft's id in their browser (published again, it is replaced); its name, world and level (the Level as JSON); the
-- fewest moves it can be won in, and the moves its maker won it in; how often it was begun and won; the stars it was given (their sum and how many gave
-- them); when it was first published.
CREATE TABLE workshop_levels (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  draft_id TEXT NOT NULL,
  name TEXT NOT NULL,
  world INTEGER NOT NULL,
  level TEXT NOT NULL,
  fewest INTEGER NOT NULL,
  author_moves INTEGER NOT NULL,
  plays INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  stars_sum INTEGER NOT NULL DEFAULT 0,
  stars_count INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL,
  UNIQUE (user_id, draft_id)
);
CREATE INDEX workshop_levels_created ON workshop_levels (created);
CREATE INDEX workshop_levels_plays ON workshop_levels (plays);

-- The stars (1 to 5) each player gave a level, one each, changed as they like; gone with the level.
CREATE TABLE workshop_ratings (
  user_id TEXT NOT NULL REFERENCES users(id),
  level_id TEXT NOT NULL REFERENCES workshop_levels(id) ON DELETE CASCADE,
  stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  PRIMARY KEY (user_id, level_id)
);
CREATE INDEX workshop_levels_stars ON workshop_levels (stars_count);
