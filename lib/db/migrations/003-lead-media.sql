-- Шаг 3: карточка показывает файл с Викисклада, поэтому его лицензия, автор и страница файла хранятся вместе с темой.
ALTER TABLE topics ADD COLUMN lead_media_json TEXT NOT NULL DEFAULT 'null';
