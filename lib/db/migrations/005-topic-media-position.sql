-- Step 5: the gallery keeps the order it was ranked in, so a new lead file can take the first place.
ALTER TABLE topic_media ADD COLUMN position INTEGER NOT NULL DEFAULT 0;
