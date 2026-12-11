-- Step 3: the card shows a Commons file, so its licence, author and file page are stored with the topic.
ALTER TABLE topics ADD COLUMN lead_media_json TEXT NOT NULL DEFAULT 'null';
