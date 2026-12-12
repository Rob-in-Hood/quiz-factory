-- Step 4: the feed keeps the wiki's own ranking, so the weighted score and its breakdown are gone.
DROP INDEX IF EXISTS idx_topics_popularity;
ALTER TABLE topics DROP COLUMN popularity;
ALTER TABLE topics DROP COLUMN breakdown_json;
