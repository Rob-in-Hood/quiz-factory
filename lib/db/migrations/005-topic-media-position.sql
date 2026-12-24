-- Шаг 5: галерея хранит порядок, полученный при отборе, поэтому новый главный файл может занять первое место.
ALTER TABLE topic_media ADD COLUMN position INTEGER NOT NULL DEFAULT 0;
