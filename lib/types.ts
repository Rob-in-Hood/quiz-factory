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
  /** `ns` of the page: `0` is an article, `-1` is Special. */
  namespaceId: number;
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

/** Why a candidate from the daily ranking is or is not used as a quiz topic. */
export type TopicFitReason = "service_page" | "short_lead" | "no_media";

export type TopicFitCheck = { fits: true } | { fits: false; reason: TopicFitReason };

/** What the feed checks: the page namespace, the ranking title, the lead extract and whether a usable file exists. */
export type TopicFitInput = {
  /** `ns` from the extract response: anything but `0` is not an article, aliases included. */
  namespaceId: number;
  title: string;
  /** Lead extract (`exintro=1`); an article still needs enough full text for facts. */
  lead: string;
  /** A file left after `isUsableMedia`: the feed only learns whether one exists, the gallery lives on the topic page. */
  hasUsableMedia: boolean;
};

/** Weighted contributions that add up to `popularity`, so a screen can explain the score. */
export type PopularityBreakdown = {
  views: number;
  trend: number;
  rank: number;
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
