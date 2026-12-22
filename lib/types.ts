/** Domain types shared by the source layer, the repository and the screens. */
import type { ErrorKind, FactSection, FactType, RunStage, TopicFitReason } from "./consts";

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

/** A fact as extraction leaves it: the wording of the fact and the exact quote that proves it. */
export type FactCandidate = {
  /** Wording a question is built from; extraction keeps the article sentence here. */
  text: string;
  /** The sentence exactly as it appears in the article. */
  snippet: string;
  section: FactSection;
  factType: FactType;
  /** Suggested difficulty 1..3; extraction leaves it open. */
  difficultyHint: number | null;
};

/** Token counts the AI provider reported for one reply; stored with the generation run. */
export type AiUsage = {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
};

/** Ready-to-show error: no stacks, no status codes, no raw provider text. */
export type AppError = {
  kind: ErrorKind;
  title: string;
  message: string;
  retryable: boolean;
  stage?: RunStage;
};

/** Server actions never throw at the client: they return either data or a showable error. */
export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: AppError };
