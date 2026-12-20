-- The site's admins (worker/admin.ts), named by the super admin (the secret SUPER_ADMIN_ID, in no table): they open
-- the admin screen (/admin/) and read the players' reports. Who named each, and when.
CREATE TABLE admins (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  added_by TEXT,
  added_at INTEGER NOT NULL
);
