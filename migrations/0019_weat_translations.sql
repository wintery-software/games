-- The survival guide's lines of Weat in every other language (worker/weatTranslation.ts), one row for each that is synced
-- and was translated, or could not be: `said`, JSON by language, or null, and then `trouble`, why. One that is synced and
-- has none (and is not among the page's own, src/i18n/tips.ts) waits to be translated.
CREATE TABLE weat_translations (
  text TEXT PRIMARY KEY,
  said TEXT,
  trouble TEXT,
  at INTEGER NOT NULL,
  CHECK ((said IS NULL) <> (trouble IS NULL))
);
