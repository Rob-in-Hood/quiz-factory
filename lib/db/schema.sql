-- Quiz Factory schema, version 1.
-- The version is stored in `PRAGMA user_version` and mirrored by SCHEMA_VERSION in
-- lib/db/client.ts. Bump both when tables or columns change: an older database is
-- recreated with `pnpm reset` instead of being migrated.
--
CREATE TABLE IF NOT EXISTS topics (
  id             INTEGER PRIMARY KEY,
  title          TEXT    NOT NULL,
  wiki_title     TEXT    NOT NULL,
  project        TEXT    NOT NULL,
  views_day      INTEGER NOT NULL DEFAULT 0,
  views_7d       INTEGER NOT NULL DEFAULT 0,
  trend_pct      REAL    NOT NULL DEFAULT 0,
  rank           INTEGER,
  popularity     REAL    NOT NULL DEFAULT 0,
  breakdown_json TEXT    NOT NULL DEFAULT '{}',
  summary        TEXT,
  lead_image_url TEXT,
  fetched_at     TEXT    NOT NULL,
  UNIQUE (project, wiki_title)
);

CREATE INDEX IF NOT EXISTS idx_topics_popularity ON topics (popularity DESC);

CREATE TABLE IF NOT EXISTS topic_sources (
  id         INTEGER PRIMARY KEY,
  topic_id   INTEGER NOT NULL REFERENCES topics (id) ON DELETE CASCADE,
  kind       TEXT    NOT NULL CHECK (kind IN ('article', 'commons')),
  title      TEXT    NOT NULL,
  url        TEXT    NOT NULL,
  snippet    TEXT,
  author     TEXT,
  license    TEXT,
  fetched_at TEXT    NOT NULL,
  UNIQUE (topic_id, url)
);

CREATE INDEX IF NOT EXISTS idx_topic_sources_topic ON topic_sources (topic_id);

CREATE TABLE IF NOT EXISTS topic_media (
  id            INTEGER PRIMARY KEY,
  topic_id      INTEGER NOT NULL REFERENCES topics (id) ON DELETE CASCADE,
  source_id     INTEGER REFERENCES topic_sources (id) ON DELETE SET NULL,
  file_page_url TEXT    NOT NULL,
  thumb_url     TEXT    NOT NULL,
  license       TEXT,
  author        TEXT,
  caption       TEXT,
  UNIQUE (topic_id, thumb_url)
);

CREATE INDEX IF NOT EXISTS idx_topic_media_topic ON topic_media (topic_id);

CREATE TABLE IF NOT EXISTS facts (
  id              INTEGER PRIMARY KEY,
  topic_id        INTEGER NOT NULL REFERENCES topics (id) ON DELETE CASCADE,
  source_id       INTEGER NOT NULL REFERENCES topic_sources (id) ON DELETE CASCADE,
  text            TEXT    NOT NULL,
  snippet         TEXT    NOT NULL,
  section         TEXT    NOT NULL CHECK (section IN ('lead', 'body')),
  fact_type       TEXT    NOT NULL CHECK (fact_type IN ('date', 'number', 'entity', 'statement')),
  difficulty_hint INTEGER CHECK (difficulty_hint BETWEEN 1 AND 3)
);

CREATE INDEX IF NOT EXISTS idx_facts_topic ON facts (topic_id);

CREATE TABLE IF NOT EXISTS quiz_sets (
  id         INTEGER PRIMARY KEY,
  topic_id   INTEGER NOT NULL REFERENCES topics (id) ON DELETE CASCADE,
  provider   TEXT    NOT NULL CHECK (provider IN ('pollinations', 'rules')),
  status     TEXT    NOT NULL CHECK (status IN ('pending', 'ready', 'failed')),
  created_at TEXT    NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_quiz_sets_topic ON quiz_sets (topic_id);

CREATE TABLE IF NOT EXISTS quizzes (
  id               INTEGER PRIMARY KEY,
  set_id           INTEGER NOT NULL REFERENCES quiz_sets (id) ON DELETE CASCADE,
  title            TEXT    NOT NULL,
  strategy         TEXT    NOT NULL,
  mechanic_mix     TEXT    NOT NULL,
  difficulty       INTEGER NOT NULL CHECK (difficulty BETWEEN 1 AND 3),
  generation_state TEXT    NOT NULL DEFAULT 'generated' CHECK (generation_state IN ('generated', 'edited')),
  readiness        TEXT    NOT NULL DEFAULT 'draft' CHECK (readiness IN ('draft', 'ready')),
  provider         TEXT    NOT NULL CHECK (provider IN ('pollinations', 'rules'))
);

CREATE INDEX IF NOT EXISTS idx_quizzes_set ON quizzes (set_id);

CREATE TABLE IF NOT EXISTS generation_runs (
  id          INTEGER PRIMARY KEY,
  topic_id    INTEGER NOT NULL REFERENCES topics (id) ON DELETE CASCADE,
  quiz_id     INTEGER REFERENCES quizzes (id) ON DELETE SET NULL,
  stage       TEXT    NOT NULL CHECK (stage IN ('sources', 'facts', 'questions', 'media')),
  status      TEXT    NOT NULL CHECK (status IN ('ok', 'failed')),
  provider    TEXT,
  error       TEXT,
  usage_json  TEXT,
  started_at  TEXT    NOT NULL,
  finished_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_generation_runs_topic ON generation_runs (topic_id, started_at DESC);

CREATE TABLE IF NOT EXISTS questions (
  id          INTEGER PRIMARY KEY,
  quiz_id     INTEGER NOT NULL REFERENCES quizzes (id) ON DELETE CASCADE,
  mechanic    TEXT    NOT NULL CHECK (mechanic IN ('multiple_choice', 'guess_by_image', 'true_or_myth')),
  prompt      TEXT    NOT NULL,
  explanation TEXT,
  source_id   INTEGER REFERENCES topic_sources (id) ON DELETE SET NULL,
  media_id    INTEGER REFERENCES topic_media (id) ON DELETE SET NULL,
  difficulty  INTEGER NOT NULL CHECK (difficulty BETWEEN 1 AND 3),
  origin      TEXT    NOT NULL CHECK (origin IN ('generated', 'editor')),
  state       TEXT    NOT NULL CHECK (state IN ('generated', 'edited')),
  position    INTEGER NOT NULL,
  UNIQUE (quiz_id, position)
);

CREATE INDEX IF NOT EXISTS idx_questions_quiz ON questions (quiz_id, position);

CREATE TABLE IF NOT EXISTS answer_options (
  id          INTEGER PRIMARY KEY,
  question_id INTEGER NOT NULL REFERENCES questions (id) ON DELETE CASCADE,
  text        TEXT    NOT NULL,
  media_id    INTEGER REFERENCES topic_media (id) ON DELETE SET NULL,
  is_correct  INTEGER NOT NULL CHECK (is_correct IN (0, 1)),
  position    INTEGER NOT NULL,
  UNIQUE (question_id, position)
);

CREATE INDEX IF NOT EXISTS idx_answer_options_question ON answer_options (question_id, position);

CREATE TABLE IF NOT EXISTS attempts (
  id               INTEGER PRIMARY KEY,
  quiz_id          INTEGER NOT NULL REFERENCES quizzes (id) ON DELETE CASCADE,
  started_at       TEXT    NOT NULL,
  finished_at      TEXT,
  score            REAL,
  total            INTEGER,
  accuracy         REAL,
  final_difficulty REAL
);

CREATE INDEX IF NOT EXISTS idx_attempts_quiz ON attempts (quiz_id, started_at DESC);

CREATE TABLE IF NOT EXISTS attempt_answers (
  id            INTEGER PRIMARY KEY,
  attempt_id    INTEGER NOT NULL REFERENCES attempts (id) ON DELETE CASCADE,
  question_id   INTEGER REFERENCES questions (id) ON DELETE SET NULL,
  option_id     INTEGER REFERENCES answer_options (id) ON DELETE SET NULL,
  is_correct    INTEGER NOT NULL CHECK (is_correct IN (0, 1)),
  difficulty_at REAL    NOT NULL,
  ms_spent      INTEGER
);

CREATE INDEX IF NOT EXISTS idx_attempt_answers_attempt ON attempt_answers (attempt_id);

CREATE TABLE IF NOT EXISTS adaptation_state (
  key        TEXT NOT NULL,
  scope      TEXT NOT NULL CHECK (scope IN ('global', 'mechanic', 'source', 'quiz')),
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (scope, key)
);

CREATE TABLE IF NOT EXISTS adaptation_events (
  id           INTEGER PRIMARY KEY,
  created_at   TEXT NOT NULL,
  scope        TEXT NOT NULL CHECK (scope IN ('global', 'mechanic', 'source', 'quiz')),
  key          TEXT NOT NULL,
  before       TEXT,
  after        TEXT,
  reason       TEXT NOT NULL,
  trigger      TEXT NOT NULL CHECK (trigger IN ('player', 'editor', 'reset')),
  payload_json TEXT
);

CREATE INDEX IF NOT EXISTS idx_adaptation_events_created ON adaptation_events (created_at DESC);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
