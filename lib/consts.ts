/** Пути отсчитываются от корня репозитория: оттуда запускаются и приложение, и скрипты. */
export const DATA_DIR = "data";
export const CACHE_DIR = `${DATA_DIR}/cache`;
export const FIXTURES_DIR = `${DATA_DIR}/fixtures`;

/** Викимедиа требует опознаваемый User-Agent с адресом для связи; этот не содержит личных данных. */
export const USER_AGENT =
  "QuizFactory/0.1 (https://github.com/Rob-in-Hood/quiz-factory; local prototype)";

/** Политика запросов, общая для всех внешних вызовов. */
export const HTTP = {
  timeoutMs: 20_000,
  retries: 2,
  backoffMs: 400,
  /** Сколько вызывающий код может ждать по `Retry-After`: рендер не может ждать целый час. */
  maxRetryAfterMs: 5_000,
} as const;

/** Сколько времени неопубликованный рейтинг запоминается как отсутствующий. */
export const NOT_PUBLISHED_TTL_MS = 15 * 60 * 1000;

export const CACHE_TTL_MS = {
  top: 6 * 60 * 60 * 1000,
  trend: 6 * 60 * 60 * 1000,
  extract: 24 * 60 * 60 * 1000,
  media: 7 * 24 * 60 * 60 * 1000,
} as const;

/** Адреса Викимедиа и сегменты пути сервиса pageviews. */
export const WIKIMEDIA = {
  restBase: "https://wikimedia.org/api/rest_v1/metrics/pageviews",
  commonsHost: "commons.wikimedia.org",
  access: "all-access",
  agent: "all-agents",
  /** Рейтинг публикуется с задержкой, поэтому последние дни проверяются по одному. */
  topDateAttempts: 3,
} as const;

/** Тренд: последние три дня сравниваются с предыдущей неделей. */
export const TREND = {
  windowDays: 10,
  recentDays: 3,
  weekDays: 7,
  pctPrecision: 4,
  maxFilledDays: 400,
} as const;

/** Политика медиа: что показывает тема и какие файлы пригодны. */
export const MEDIA = {
  limit: 6,
  candidates: 15,
  imageInfoChunk: 5,
  /** Лента только выясняет, есть ли пригодный файл, поэтому хватает одного блока кандидатов. */
  countWindow: 5,
  minWidth: 320,
  mimeTypes: ["image/jpeg", "image/png", "image/webp"] as readonly string[],
  authorLimit: 120,
  captionLimit: 200,
  /** Основы из пяти букв ловят словоформы слова темы. */
  topicWord: { minLength: 5, stemLength: 5, limit: 6 },
} as const;

/** Пригодность темы: заглавная страница, список, страница календаря или заготовка — ещё не тема. */
export const TOPIC_FIT = {
  /** Защита ленты от заготовок: самый короткий лид в измеренном топе — 201 знак. */
  minLeadChars: 200,
  /** Агрегаторы отвечают таблицей вместо предмета статьи. */
  excludedStarts: ["список ", "list of "] as readonly string[],
  /** Заглавные страницы проектов. */
  excludedTitles: ["main page", "заглавная страница"] as readonly string[],
} as const;

export const TOPIC_FIT_REASONS = {
  service_page: "service_page",
  short_lead: "short_lead",
  no_media: "no_media",
} as const;

export type TopicFitReason =
  (typeof TOPIC_FIT_REASONS)[keyof typeof TOPIC_FIT_REASONS];

export const TOPIC_SOURCE_KINDS = {
  article: "article",
  commons: "commons",
} as const;

export type TopicSourceKind =
  (typeof TOPIC_SOURCE_KINDS)[keyof typeof TOPIC_SOURCE_KINDS];

/** Что показывает лента и сколько запросов она может потратить на сбор. */
export const TOPIC_FEED = {
  /** Карточек в ленте и строк в снимке. */
  limit: 12,
  /** Сколько позиций рейтинга проверяется, прежде чем лента сдаётся на этот день. */
  candidates: 40,
  /** Старые снимки пересобираются: сам рейтинг кэшируется на шесть часов. */
  refreshAfterMs: 6 * 60 * 60 * 1000,
  /** Для карточки лид обрезается по границе слова. */
  summaryChars: 220,
} as const;

/** Страница темы читает источники и галерею один раз: кэш запросов отдаёт те же ответы. */
export const TOPIC_PAGE = {
  /** Материалы старше выдержки читаются заново, чтобы страница следовала за статьёй. */
  materialsTtlMs: CACHE_TTL_MS.extract,
} as const;

/** Извлечение фактов: когда текст годится для вопросов и какие предложения сохраняются. */
export const FACTS = {
  /** Статья, полный текст которой короче этого порога, отбрасывается ещё до извлечения фактов. */
  minTextChars: 800,
  minSentenceChars: 60,
  maxSentenceChars: 220,
} as const;

export const FACT_SECTIONS = {
  lead: "lead",
  body: "body",
} as const;

export type FactSection = (typeof FACT_SECTIONS)[keyof typeof FACT_SECTIONS];

export const FACT_TYPES = {
  date: "date",
  number: "number",
  entity: "entity",
  statement: "statement",
} as const;

export type FactType = (typeof FACT_TYPES)[keyof typeof FACT_TYPES];

export const FACT_REJECTION_REASONS = {
  short_text: "short_text",
  no_facts: "no_facts",
} as const;

export type FactRejectionReason =
  (typeof FACT_REJECTION_REASONS)[keyof typeof FACT_REJECTION_REASONS];

/** Механики вопросов и провайдеры генерации: имена, которые хранит база. */
export const QUESTION_MECHANICS = {
  multipleChoice: "multiple_choice",
  guessByImage: "guess_by_image",
  trueOrMyth: "true_or_myth",
} as const;

export type QuestionMechanic =
  (typeof QUESTION_MECHANICS)[keyof typeof QUESTION_MECHANICS];

export const LLM_PROVIDERS = {
  pollinations: "pollinations",
  rules: "rules",
} as const;

export type LlmProvider = (typeof LLM_PROVIDERS)[keyof typeof LLM_PROVIDERS];

/** Пять стратегий викторин: каждая из них становится одной викториной набора. */
export const QUIZ_STRATEGIES = {
  guessByImage: "guess_by_image",
  leadFacts: "lead_facts",
  clozeNumbers: "cloze_numbers",
  trueOrMyth: "true_or_myth",
  mixed: "mixed",
} as const;

export type QuizStrategy = (typeof QUIZ_STRATEGIES)[keyof typeof QUIZ_STRATEGIES];

/** Пока запуск набора идёт, набор в состоянии pending; у failed этап остановки хранится в generation_runs. */
export const QUIZ_SET_STATUSES = {
  pending: "pending",
  ready: "ready",
  failed: "failed",
} as const;

export type QuizSetStatus = (typeof QUIZ_SET_STATUSES)[keyof typeof QUIZ_SET_STATUSES];

/** Кто написал сохранённый вопрос: генератор или редактор. */
export const QUESTION_ORIGINS = {
  generated: "generated",
  editor: "editor",
} as const;

export type QuestionOrigin = (typeof QUESTION_ORIGINS)[keyof typeof QUESTION_ORIGINS];

/** Менял ли редактор сохранённый вопрос после генерации. */
export const QUESTION_STATES = {
  generated: "generated",
  edited: "edited",
} as const;

export type QuestionState = (typeof QUESTION_STATES)[keyof typeof QUESTION_STATES];

/** Менял ли редактор викторину; готовность отвечает, можно ли её публиковать. */
export const QUIZ_GENERATION_STATES = {
  generated: "generated",
  edited: "edited",
} as const;

export type QuizGenerationState =
  (typeof QUIZ_GENERATION_STATES)[keyof typeof QUIZ_GENERATION_STATES];

export const QUIZ_READINESS = {
  draft: "draft",
  ready: "ready",
} as const;

export type QuizReadiness = (typeof QUIZ_READINESS)[keyof typeof QUIZ_READINESS];

/** Проверки, которые проходит викторина, прежде чем редактор отметит её «готовой к публикации». */
export const QUIZ_READINESS_RULES = {
  minQuestions: 3,
} as const;

/** Почему викторина не прошла проверку готовности; редактор перечисляет проверки и называет вопрос. */
export const QUIZ_VALIDATION_ISSUES = {
  fewQuestions: "few_questions",
  unsourcedQuestion: "unsourced_question",
  answerCount: "answer_count",
} as const;

export type QuizValidationIssue =
  (typeof QUIZ_VALIDATION_ISSUES)[keyof typeof QUIZ_VALIDATION_ISSUES];

/** Начисление баллов: верный ответ стоит один балл; смешанная викторина добавляет полбалла за ответ выше целевой сложности. */
export const SCORING = {
  basePoints: 1,
  aboveDifficultyBonus: 0.5,
  /** Попытка показывается как доля от максимума, который можно было набрать. */
  percentScale: 100,
} as const;

/** Адаптация: цикл игрока двигает целевую сложность. */
export const ADAPTATION = {
  /** Начало каждой попытки; способность и целевая сложность остаются на шкале сложности вопроса 1..3. */
  abilityStart: 2,
  levelMin: 1,
  levelMax: 3,
  /** Два верных ответа подряд поднимают способность на этот шаг. */
  stepUp: 1,
  correctStreakForStepUp: 2,
  /** Одна ошибка опускает способность на этот шаг со знаком. */
  stepDown: -1,
  /** Точность по завершённым попыткам сдвигает цель на это смещение. */
  difficultyBias: 0,
  difficultyBiasMin: -1,
  difficultyBiasMax: 1,
  /** Средняя точность ниже этого порога ставит смещение на нижнюю границу, выше — на верхнюю, между ними — в ноль. */
  lowAccuracy: 0.4,
  highAccuracy: 0.8,
} as const;

/** Область `adaptation_state`: каждый параметр адаптации относится к глобальному циклу игрока. */
export const ADAPTATION_SCOPES = {
  global: "global",
} as const;

export type AdaptationScope = (typeof ADAPTATION_SCOPES)[keyof typeof ADAPTATION_SCOPES];

/** Ключи `adaptation_state` для параметров, которые читает плеер. */
export const ADAPTATION_KEYS = {
  abilityStart: "ability_start",
  stepUp: "step_up",
  stepDown: "step_down",
  difficultyBias: "difficulty_bias",
} as const;

/** Кто сдвинул параметр: завершённое прохождение или кнопка сброса. */
export const ADAPTATION_TRIGGERS = {
  player: "player",
  reset: "reset",
} as const;

export type AdaptationTrigger = (typeof ADAPTATION_TRIGGERS)[keyof typeof ADAPTATION_TRIGGERS];

/** Почему сигнал или кнопка сброса сдвинули параметр; `adaptation_events.reason` хранит это значение. */
export const ADAPTATION_REASONS = {
  attemptAccuracy: "attempt_accuracy",
  /** Кнопка сброса вернула параметр к начальному значению. */
  manualReset: "manual_reset",
} as const;

export type AdaptationReason = (typeof ADAPTATION_REASONS)[keyof typeof ADAPTATION_REASONS];

/** Сколько последних записей журнала адаптации показывает экран `/adaptation`. */
export const ADAPTATION_EVENTS = {
  limit: 50,
} as const;

/** Генерация по правилам: обычный код без модели, работает офлайн за миллисекунды. */
export const RULES = {
  /** Вопросов в одной викторине; проверке редактора нужно не меньше трёх. */
  questionsPerQuiz: 5,
  /** Вариантов помимо верного. */
  distractors: 3,
  /** Два числа могут подменять друг друга в пределах этого множителя: «один порядок величины». */
  magnitudeRatio: 10,
} as const;

/** Pollinations: публичный ИИ без ключа; один запрос собирает одну викторину. */
export const POLLINATIONS = {
  url: "https://text.pollinations.ai/openai",
  /** Бесплатная модель из списка `GET /models` для анонимного доступа; замерена при планировании 2026-12-08. */
  model: "openai-fast",
  /** Одна попытка без повторов: медленный ответ сразу передаёт викторину провайдеру правил. */
  timeoutMs: 15_000,
  /** Сколько фактов несёт один запрос: хватает на викторину и не перегружает один ответ. */
  factWindow: 12,
  /** Анонимный доступ даёт один ответ в 45 с; применяется, когда 402 пришёл без Retry-After. */
  defaultCooldownMs: 45_000,
  /** Ответ ИИ кэшируется на сутки, как и выдержка статьи. */
  cacheTtlMs: 24 * 60 * 60 * 1000,
  /** Границы длины текста, который модель может вернуть в одном поле. */
  maxPromptChars: 400,
  maxOptionChars: 220,
} as const;

/** Почему вместо провайдера ИИ ответил провайдер правил. */
export const AI_FALLBACK_REASONS = {
  rateLimited: "rate_limited",
  timeout: "timeout",
  network: "network",
  http: "http",
  invalid: "invalid",
  inaccurate: "inaccurate",
  noMaterial: "no_material",
} as const;

export type AiFallbackReason =
  (typeof AI_FALLBACK_REASONS)[keyof typeof AI_FALLBACK_REASONS];

/** Почему ворота точности отбросили вопрос: цитата из источника его не подтвердила. */
export const ACCURACY_REJECTION_REASONS = {
  no_single_answer: "no_single_answer",
  unknown_truth_label: "unknown_truth_label",
  answer_not_in_quote: "answer_not_in_quote",
  number_not_in_quote: "number_not_in_quote",
  statement_not_in_quote: "statement_not_in_quote",
  myth_matches_quote: "myth_matches_quote",
  number_not_in_material: "number_not_in_material",
  answer_not_topic: "answer_not_topic",
  media_not_in_gallery: "media_not_in_gallery",
} as const;

export type AccuracyRejectionReason =
  (typeof ACCURACY_REJECTION_REASONS)[keyof typeof ACCURACY_REJECTION_REASONS];

/** Что пропуск в вопросе с пропуском вырезает из цитаты: год, число, название в кавычках или имя собственное. */
export const CLOZE_KINDS = {
  year: "year",
  number: "number",
  quoted: "quoted",
  name: "name",
} as const;

export type ClozeKind = (typeof CLOZE_KINDS)[keyof typeof CLOZE_KINDS];

export const DATA_MODES = {
  live: "live",
  fixtures: "fixtures",
} as const;

export type DataMode = (typeof DATA_MODES)[keyof typeof DATA_MODES];

export const FIXTURE_ERROR_REASONS = {
  config: "config",
  missing: "missing",
  file: "file",
  schema: "schema",
} as const;

export type FixtureErrorReason =
  (typeof FIXTURE_ERROR_REASONS)[keyof typeof FIXTURE_ERROR_REASONS];

export const DEFAULT_WIKI_PROJECT = "ru.wikipedia";
export const DEFAULT_DATA_MODE = DATA_MODES.live;
export const DEFAULT_LLM_PROVIDER = LLM_PROVIDERS.pollinations;

/** Этапы запуска: общие имена для сохранённых этапов и для упавшего этапа на экране. */
export const RUN_STAGES = {
  sources: "sources",
  facts: "facts",
  questions: "questions",
  media: "media",
} as const;

export type RunStage = (typeof RUN_STAGES)[keyof typeof RUN_STAGES];

/** Этап запуска: `ok` хранит затраченное время, упавший этап хранит причину. */
export const RUN_STATUSES = {
  ok: "ok",
  failed: "failed",
} as const;

export type RunStatus = (typeof RUN_STATUSES)[keyof typeof RUN_STATUSES];

/** Почему остановился запуск генерации; экран называет этап и причину по-русски. */
export const GENERATION_ERROR_REASONS = {
  provider: "provider",
  topicMissing: "topic_missing",
  noArticle: "no_article",
  shortText: FACT_REJECTION_REASONS.short_text,
  noFacts: FACT_REJECTION_REASONS.no_facts,
  noQuestions: "no_questions",
  mediaMissing: "media_missing",
} as const;

export type GenerationErrorReason =
  (typeof GENERATION_ERROR_REASONS)[keyof typeof GENERATION_ERROR_REASONS];

export const ERROR_KINDS = {
  config: "config",
  network: "network",
  timeout: "timeout",
  notFound: "notFound",
  storage: "storage",
  validation: "validation",
  auth: "auth",
  conflict: "conflict",
  unknown: "unknown",
} as const;

export type ErrorKind = (typeof ERROR_KINDS)[keyof typeof ERROR_KINDS];

export const WIKIMEDIA_ERROR_KINDS = {
  timeout: "timeout",
  network: "network",
  http: "http",
  schema: "schema",
  cache: "cache",
  missing: "missing",
  config: "config",
} as const;

export type WikimediaErrorKind =
  (typeof WIKIMEDIA_ERROR_KINDS)[keyof typeof WIKIMEDIA_ERROR_KINDS];

export const TOAST_TONES = {
  error: "error",
  success: "success",
  info: "info",
} as const;

export type ToastTone = (typeof TOAST_TONES)[keyof typeof TOAST_TONES];

/** Политика всплывающих сообщений: ошибки висят до закрытия, остальные исчезают сами. */
export const TOAST = {
  max: 4,
  dedupeWindowMs: 3_000,
  successMs: 4_000,
  infoMs: 4_000,
} as const;
