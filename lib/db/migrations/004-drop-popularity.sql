-- Шаг 4: лента следует собственному рейтингу вики, поэтому взвешенная оценка и её разбивка удалены.
DROP INDEX IF EXISTS idx_topics_popularity;
ALTER TABLE topics DROP COLUMN popularity;
ALTER TABLE topics DROP COLUMN breakdown_json;
