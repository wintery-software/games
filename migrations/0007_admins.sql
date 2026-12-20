-- The site's admins (worker/admin.ts): they open the admin screen (/admin/), read the players' reports and name
-- other admins. The first is the account named in FIRST_ADMIN, claiming it while there is none; each after it is
-- named by an admin.
CREATE TABLE admins (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  added_by TEXT,
  added INTEGER NOT NULL
);
