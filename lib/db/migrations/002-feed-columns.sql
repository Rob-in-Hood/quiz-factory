-- Шаг 2: лента хранит ряд для спарклайна и признак того, есть ли у тренда база для сравнения.
ALTER TABLE topics ADD COLUMN has_baseline INTEGER NOT NULL DEFAULT 0;
ALTER TABLE topics ADD COLUMN daily_json TEXT NOT NULL DEFAULT '[]';
