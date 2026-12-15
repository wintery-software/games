-- How many times the account has been given chips again, having run out (领取; worker/seats.ts, claim): CLAIMS at most.
ALTER TABLE users ADD COLUMN claims INTEGER NOT NULL DEFAULT 0;
