/** Domain types shared by the source layer, the repository and the screens. */

export type TopArticle = {
  title: string;
  views: number;
  rank: number;
};

export type PageviewsTop = {
  date: string;
  project: string;
  articles: TopArticle[];
};

export type DailyViews = {
  date: string;
  views: number;
};

export type TopicTrend = {
  views7d: number;
  /** Fraction, not percent: `0.34` is `+34%`. Zero when there is no baseline. */
  trendPct: number;
  hasBaseline: boolean;
  recentMean: number;
  previousWeekMean: number;
  daily: DailyViews[];
};

export type TopicExtract = {
  title: string;
  description: string | null;
  extract: string;
  url: string;
  leadImageUrl: string | null;
  leadImageName: string | null;
};

export type TopicMediaItem = {
  fileTitle: string;
  filePageUrl: string;
  thumbUrl: string;
  mime: string;
  width: number;
  license: string | null;
  licenseUrl: string | null;
  author: string | null;
  caption: string | null;
  isLead: boolean;
};

/** What went wrong, in terms a screen can act on. */
export type ErrorKind =
  | "network"
  | "timeout"
  | "notFound"
  | "storage"
  | "validation"
  | "auth"
  | "conflict"
  | "unknown";

/** Ready-to-show error: no stacks, no status codes, no raw provider text. */
export type AppError = {
  kind: ErrorKind;
  title: string;
  message: string;
  retryable: boolean;
};

/** Server actions never throw at the client: they return either data or a showable error. */
export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: AppError };
