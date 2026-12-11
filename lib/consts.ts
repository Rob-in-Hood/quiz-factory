/** Paths are relative to the repository root: the app and the scripts run from there. */
export const DATA_DIR = "data";
export const CACHE_DIR = `${DATA_DIR}/cache`;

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

/** Popularity: 0.5·views + 0.3·trend + 0.2·rank, every term 0..1. */
export const POPULARITY = {
  weights: { views: 0.5, trend: 0.3, rank: 0.2 },
  /** The trend term stops at ±100%: the cached «Сталин» series reaches +241%. */
  trendClamp: 1,
  /** The rank term is `1 − rank / rankScale`, so rank 100 and worse contribute nothing. */
  rankScale: 100,
  precision: 4,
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

export const DEFAULT_WIKI_PROJECT = "ru.wikipedia";
export const DEFAULT_DATA_MODE = "live";
export const DEFAULT_LLM_PROVIDER = "pollinations";

/** Toast policy: errors stay until dismissed, the rest fade out on their own. */
export const TOAST = {
  max: 4,
  dedupeWindowMs: 3_000,
  successMs: 4_000,
  infoMs: 4_000,
} as const;
