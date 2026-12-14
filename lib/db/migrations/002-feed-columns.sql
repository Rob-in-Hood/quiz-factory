-- Step 2: the feed keeps the sparkline series and whether a trend has a baseline.
ALTER TABLE topics ADD COLUMN has_baseline INTEGER NOT NULL DEFAULT 0;
ALTER TABLE topics ADD COLUMN daily_json TEXT NOT NULL DEFAULT '[]';
