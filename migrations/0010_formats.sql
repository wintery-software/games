-- How an account has dates, times, numbers and money written (src/shared/formats.ts), as JSON; null: as each browser's region has it.
ALTER TABLE users ADD COLUMN formats TEXT;
