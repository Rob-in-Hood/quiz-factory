/** Paths are relative to the repository root: the app and the scripts run from there. */
export const DATA_DIR = "data";
export const CACHE_DIR = `${DATA_DIR}/cache`;
export const FIXTURES_DIR = `${DATA_DIR}/fixtures`;

/** Wikimedia requires an identifying User-Agent with a contact address; this one carries no personal data. */
export const USER_AGENT =
  "QuizFactory/0.1 (https://github.com/Rob-in-Hood/quiz-factory; local prototype)";

/** Request policy shared by every external call. */
export const HTTP = {
  timeoutMs: 20_000,
  retries: 2,
  backoffMs: 400,
  /** How long a caller may wait out a `Retry-After`; a render cannot wait for an hour. */
  maxRetryAfterMs: 5_000,
} as const;

/** How long an unpublished ranking is remembered as missing. */
export const NOT_PUBLISHED_TTL_MS = 15 * 60 * 1000;

export const CACHE_TTL_MS = {
  top: 6 * 60 * 60 * 1000,
  trend: 6 * 60 * 60 * 1000,
  extract: 24 * 60 * 60 * 1000,
  media: 7 * 24 * 60 * 60 * 1000,
} as const;

/** Wikimedia endpoints and the path segments of the pageviews service. */
export const WIKIMEDIA = {
  restBase: "https://wikimedia.org/api/rest_v1/metrics/pageviews",
  commonsHost: "commons.wikimedia.org",
  access: "all-access",
  agent: "all-agents",
  /** The ranking is published late, so the newest days are probed one by one. */
  topDateAttempts: 3,
} as const;

/** Trend: the last three days against the previous week. */
export const TREND = {
  windowDays: 10,
  recentDays: 3,
  weekDays: 7,
  pctPrecision: 4,
  maxFilledDays: 400,
} as const;

/** Media policy: what a topic shows and which files are usable. */
export const MEDIA = {
  limit: 6,
  candidates: 15,
  imageInfoChunk: 5,
  /** The feed only asks whether any file is usable, so one chunk of candidates is enough. */
  countWindow: 5,
  minWidth: 320,
  mimeTypes: ["image/jpeg", "image/png", "image/webp"] as readonly string[],
  authorLimit: 120,
  captionLimit: 200,
  /** Five-letter stems catch inflected forms of a topic word. */
  topicWord: { minLength: 5, stemLength: 5, limit: 6 },
} as const;

/** Topic fitness: a landing page, a list, a calendar page or a stub is not a topic. */
export const TOPIC_FIT = {
  /** A stub guard for the feed: the smallest lead in the measured top was 201 characters. */
  minLeadChars: 200,
  /** Aggregators answer with a table instead of a subject. */
  excludedStarts: ["список ", "list of "] as readonly string[],
  /** Project landing pages. */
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

/** What the feed shows and how many requests it may spend to collect it. */
export const TOPIC_FEED = {
  /** Cards on the feed and rows in the snapshot. */
  limit: 12,
  /** Ranking entries checked before the feed gives up on the day. */
  candidates: 40,
  /** Older snapshots are rebuilt: the ranking itself is cached for six hours. */
  refreshAfterMs: 6 * 60 * 60 * 1000,
  /** The lead is cut at a word boundary for the card. */
  summaryChars: 220,
} as const;

/** The topic page reads the sources and the gallery once: the request cache serves the same responses. */
export const TOPIC_PAGE = {
  /** Materials older than the extract are read again, so the page follows the article. */
  materialsTtlMs: CACHE_TTL_MS.extract,
} as const;

/** Fact extraction: when a text may feed questions and which sentences it keeps. */
export const FACTS = {
  /** An article whose full text is shorter than this is rejected before extraction. */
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

/** Question mechanics and generation providers: the names the database stores. */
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

/** The five quiz strategies: every one of them becomes one quiz of a set. */
export const QUIZ_STRATEGIES = {
  guessByImage: "guess_by_image",
  leadFacts: "lead_facts",
  clozeNumbers: "cloze_numbers",
  trueOrMyth: "true_or_myth",
  mixed: "mixed",
} as const;

export type QuizStrategy = (typeof QUIZ_STRATEGIES)[keyof typeof QUIZ_STRATEGIES];

/** A set is pending while its run is in flight; failed keeps the stopping stage in generation_runs. */
export const QUIZ_SET_STATUSES = {
  pending: "pending",
  ready: "ready",
  failed: "failed",
} as const;

export type QuizSetStatus = (typeof QUIZ_SET_STATUSES)[keyof typeof QUIZ_SET_STATUSES];

/** Who wrote a stored question: the generator or an editor. */
export const QUESTION_ORIGINS = {
  generated: "generated",
  editor: "editor",
} as const;

export type QuestionOrigin = (typeof QUESTION_ORIGINS)[keyof typeof QUESTION_ORIGINS];

/** Whether an editor has changed a stored question since it was generated. */
export const QUESTION_STATES = {
  generated: "generated",
  edited: "edited",
} as const;

export type QuestionState = (typeof QUESTION_STATES)[keyof typeof QUESTION_STATES];

/** Whether an editor has changed a quiz; readiness answers whether it may be published. */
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

/** Checks a quiz passes before an editor may mark it «ready to publish». */
export const QUIZ_READINESS_RULES = {
  minQuestions: 3,
} as const;

/** Why a quiz failed a readiness check; the editor lists the checks and names the question. */
export const QUIZ_VALIDATION_ISSUES = {
  fewQuestions: "few_questions",
  unsourcedQuestion: "unsourced_question",
  answerCount: "answer_count",
} as const;

export type QuizValidationIssue =
  (typeof QUIZ_VALIDATION_ISSUES)[keyof typeof QUIZ_VALIDATION_ISSUES];

/** Scoring: a correct answer is worth one point; the mixed quiz adds a half-point above the target difficulty. */
export const SCORING = {
  basePoints: 1,
  aboveDifficultyBonus: 0.5,
  /** An attempt is shown as a share of the maximum it could earn. */
  percentScale: 100,
} as const;

/** Adaptation: the player loop moves the target difficulty. */
export const ADAPTATION = {
  /** Start of every attempt; the ability and the target difficulty stay on the 1..3 scale of question difficulty. */
  abilityStart: 2,
  levelMin: 1,
  levelMax: 3,
  /** Two correct answers in a row raise the ability by this step. */
  stepUp: 1,
  correctStreakForStepUp: 2,
  /** One mistake lowers the ability by this signed step. */
  stepDown: -1,
  /** The accuracy across finished attempts moves the target by this bias. */
  difficultyBias: 0,
  difficultyBiasMin: -1,
  difficultyBiasMax: 1,
  /** The average accuracy below this sets the bias to its low bound, above to its high bound, in between to zero. */
  lowAccuracy: 0.4,
  highAccuracy: 0.8,
} as const;

/** The scope of `adaptation_state`: every adaptation parameter belongs to the global player loop. */
export const ADAPTATION_SCOPES = {
  global: "global",
} as const;

export type AdaptationScope = (typeof ADAPTATION_SCOPES)[keyof typeof ADAPTATION_SCOPES];

/** The `adaptation_state` keys of the parameters the player reads. */
export const ADAPTATION_KEYS = {
  abilityStart: "ability_start",
  stepUp: "step_up",
  stepDown: "step_down",
  difficultyBias: "difficulty_bias",
} as const;

/** Who moved a parameter: a finished playthrough or the reset button. */
export const ADAPTATION_TRIGGERS = {
  player: "player",
  reset: "reset",
} as const;

export type AdaptationTrigger = (typeof ADAPTATION_TRIGGERS)[keyof typeof ADAPTATION_TRIGGERS];

/** Why a signal or the reset button moved a parameter; `adaptation_events.reason` keeps the value. */
export const ADAPTATION_REASONS = {
  attemptAccuracy: "attempt_accuracy",
  /** The reset button moved the parameter back to its initial value. */
  manualReset: "manual_reset",
} as const;

export type AdaptationReason = (typeof ADAPTATION_REASONS)[keyof typeof ADAPTATION_REASONS];

/** How many newest entries of the adaptation log the `/adaptation` screen shows. */
export const ADAPTATION_EVENTS = {
  limit: 50,
} as const;

/** Rules generation: plain code, no model, works offline in milliseconds. */
export const RULES = {
  /** Questions in one quiz; the editor's validation needs at least three. */
  questionsPerQuiz: 5,
  /** Options besides the correct one. */
  distractors: 3,
  /** Two numbers may stand in for each other within this factor: «same magnitude». */
  magnitudeRatio: 10,
} as const;

/** Pollinations: public AI without a key; one request builds one quiz. */
export const POLLINATIONS = {
  url: "https://text.pollinations.ai/openai",
  /** The free model the anonymous tier lists on `GET /models`; the plan measured it on 2026-12-08. */
  model: "openai-fast",
  /** One attempt, no retry: a slow reply hands the quiz to the rules provider at once. */
  timeoutMs: 15_000,
  /** How many facts one request carries: enough for a quiz, small enough for one reply. */
  factWindow: 12,
  /** The anonymous tier serves one reply per 45 s; used when a 402 carries no Retry-After. */
  defaultCooldownMs: 45_000,
  /** An AI reply is cached for a day, like the article extract. */
  cacheTtlMs: 24 * 60 * 60 * 1000,
  /** Bounds of the text the model may return in one field. */
  maxPromptChars: 400,
  maxOptionChars: 220,
} as const;

/** Why the rules provider answered instead of the AI provider. */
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

/** Why the accuracy gate dropped a question: the source quote could not prove it. */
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

/** What a cloze blank cuts out of a quote: a year, a count, a quoted title or a proper name. */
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

/** Run stages: shared names for stored stages and for the failed stage on screen. */
export const RUN_STAGES = {
  sources: "sources",
  facts: "facts",
  questions: "questions",
  media: "media",
} as const;

export type RunStage = (typeof RUN_STAGES)[keyof typeof RUN_STAGES];

/** A stage of a run: `ok` keeps the time it took, a failed stage keeps the reason. */
export const RUN_STATUSES = {
  ok: "ok",
  failed: "failed",
} as const;

export type RunStatus = (typeof RUN_STATUSES)[keyof typeof RUN_STATUSES];

/** Why a generation run stopped; the screen names the stage and the reason in Russian. */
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

/** Toast policy: errors stay until dismissed, the rest fade out on their own. */
export const TOAST = {
  max: 4,
  dedupeWindowMs: 3_000,
  successMs: 4_000,
  infoMs: 4_000,
} as const;
