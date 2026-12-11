import { DEFAULT_WIKI_PROJECT, MEDIA, TOPIC_FEED } from "./consts";
import {
  getSetting,
  listTopics,
  saveFeed,
  setSetting,
  transaction,
  type Topic,
  type TopicInput,
} from "./db/repo";
import { computePopularity } from "./popularity";
import { checkLead, checkTopicFit, isExcludedTitle, partitionTopics } from "./sources/fitness";
import {
  assertWikiProject,
  fetchTopicExtract,
  fetchTopicMedia,
  fetchTopicTrend,
  fetchTopPageviews,
} from "./sources/wikimedia";
import type {
  DailyViews,
  PageviewsTop,
  TopicFitInput,
  TopicFitReason,
  TopicMediaItem,
} from "./types";

/** One ranking entry worth a request: the free title rules already said yes. */
export type FeedCandidate = {
  title: string;
  viewsDay: number;
  rank: number;
};

/** A candidate with everything the fitness rules and the score read. */
export type LoadedCandidate = TopicFitInput & {
  viewsDay: number;
  rank: number;
  views7d: number;
  trendPct: number;
  hasBaseline: boolean;
  daily: DailyViews[];
  summary: string | null;
  leadImageUrl: string | null;
  leadMedia: TopicMediaItem | null;
};

export type FeedSnapshot = {
  topics: TopicInput[];
  rejected: { title: string; reason: TopicFitReason }[];
};

export type FeedRefresh = {
  project: string;
  rankingDate: string;
  stored: number;
  rejected: number;
  durationMs: number;
};

/** What a screen reads: the stored cards and the date of the ranking they came from. */
export type FeedView = {
  topics: Topic[];
  rankingDate: string | null;
};

/** Keys the feed keeps in `settings`, per project, so a project switch does not borrow another feed's age. */
export const FEED_SETTINGS = {
  rankingDate: (project: string) => `feed_ranking_date:${project}`,
  refreshedAt: (project: string) => `feed_refreshed_at:${project}`,
} as const;

/** `WIKI_PROJECT` reaches host names, so the value is checked once here. */
export function feedProject(): string {
  return assertWikiProject(process.env.WIKI_PROJECT ?? DEFAULT_WIKI_PROJECT);
}

/** Service pages, lists and calendar pages are dropped before any request is spent. */
export function selectCandidates(
  top: PageviewsTop,
  limit: number = TOPIC_FEED.candidates,
): FeedCandidate[] {
  return top.articles
    .filter((article) => !isExcludedTitle(article.title))
    .slice(0, limit)
    .map((article) => ({ title: article.title, viewsDay: article.views, rank: article.rank }));
}

/** The lead is cut at a word boundary: a card shows a sentence, not a fragment. */
export function summarizeLead(lead: string, limit: number = TOPIC_FEED.summaryChars): string | null {
  const text = lead.replace(/\s+/g, " ").trim();
  if (text.length === 0) return null;
  if (text.length <= limit) return text;

  const cut = text.slice(0, limit);
  const boundary = cut.lastIndexOf(" ");
  const head = (boundary > 0 ? cut.slice(0, boundary) : cut).replace(/[,;:.–—\-\s]+$/, "");
  return `${head}…`;
}

/** Scores exactly the cards the feed shows: the views term is a min–max over the batch. */
export function buildSnapshot(
  candidates: readonly LoadedCandidate[],
  options: { project: string; fetchedAt: string; limit?: number },
): FeedSnapshot {
  const unique = [...new Map(candidates.map((candidate) => [candidate.title, candidate])).values()];
  const { fitted, rejected } = partitionTopics(unique);
  const shown = options.limit === undefined ? fitted : fitted.slice(0, options.limit);
  const scores = computePopularity(shown);

  const topics: TopicInput[] = shown.map((candidate, index) => ({
    title: candidate.title,
    wikiTitle: candidate.title,
    project: options.project,
    viewsDay: candidate.viewsDay,
    views7d: candidate.views7d,
    trendPct: candidate.trendPct,
    hasBaseline: candidate.hasBaseline,
    rank: candidate.rank,
    popularity: scores[index].popularity,
    breakdown: scores[index].breakdown,
    daily: candidate.daily,
    summary: candidate.summary,
    leadImageUrl: candidate.leadImageUrl,
    leadMedia: candidate.leadMedia,
    fetchedAt: options.fetchedAt,
  }));

  return {
    topics,
    rejected: rejected.map((candidate) => ({ title: candidate.title, reason: candidate.reason })),
  };
}

/** Reads the ranking once, collects what the rules need and stores the snapshot. */
export async function refreshFeed(
  options: { project?: string; limit?: number } = {},
): Promise<FeedRefresh> {
  const startedAt = Date.now();
  const project = assertWikiProject(options.project ?? feedProject());
  const limit = options.limit ?? TOPIC_FEED.limit;

  const ranking = await fetchTopPageviews({ project });
  const loaded = await loadCandidates(selectCandidates(ranking), project, limit);
  const fetchedAt = new Date().toISOString();
  const snapshot = buildSnapshot(loaded, { project, fetchedAt, limit });

  // Cards and freshness mark land together: the mark alone would hide a stale snapshot.
  transaction(() => {
    saveFeed(project, snapshot.topics);
    setSetting(FEED_SETTINGS.rankingDate(project), ranking.date);
    setSetting(FEED_SETTINGS.refreshedAt(project), fetchedAt);
  });

  const durationMs = Date.now() - startedAt;
  const rejectedByReason = snapshot.rejected.reduce<Record<string, number>>((totals, entry) => {
    totals[entry.reason] = (totals[entry.reason] ?? 0) + 1;
    return totals;
  }, {});

  console.info(
    `[feed] ${snapshot.topics.length} stored, ${snapshot.rejected.length} rejected in ${durationMs} ms`,
    rejectedByReason,
  );

  return {
    project,
    rankingDate: ranking.date,
    stored: snapshot.topics.length,
    rejected: snapshot.rejected.length,
    durationMs,
  };
}

/** Shows the stored snapshot and rebuilds it only when it is missing or old. */
export async function loadFeed(now: number = Date.now()): Promise<FeedView> {
  const project = feedProject();
  const stored = listTopics().filter((topic) => topic.project === project);
  const rankingDate = getSetting(FEED_SETTINGS.rankingDate(project)) ?? null;

  if (isFresh(getSetting(FEED_SETTINGS.refreshedAt(project)), now)) {
    return { topics: stored, rankingDate };
  }

  try {
    await refreshFeed({ project });
  } catch (error) {
    // A failed refresh keeps the cards we already have; without any, the error goes up.
    if (stored.length === 0) throw error;
    console.warn("[feed] refresh failed, serving the stored snapshot", error);
    return { topics: stored, rankingDate };
  }

  return {
    topics: listTopics().filter((topic) => topic.project === project),
    rankingDate: getSetting(FEED_SETTINGS.rankingDate(project)) ?? null,
  };
}

/** Six hours per snapshot; an empty day counts as fresh too, so it is not rebuilt on every request. */
function isFresh(refreshedAt: string | undefined, now: number): boolean {
  if (refreshedAt === undefined) return false;

  const stored = Date.parse(refreshedAt);
  return Number.isFinite(stored) && now - stored <= TOPIC_FEED.refreshAfterMs;
}

/** Stops once the feed is full: every extra candidate costs requests. */
async function loadCandidates(
  candidates: readonly FeedCandidate[],
  project: string,
  limit: number,
): Promise<LoadedCandidate[]> {
  const loaded: LoadedCandidate[] = [];
  const seen = new Set<string>();
  let firstError: unknown;
  let fitted = 0;

  for (const candidate of candidates) {
    if (fitted >= limit) break;

    try {
      const loadedCandidate = await loadCandidate(candidate, project, seen);
      if (loadedCandidate === null) continue;

      loaded.push(loadedCandidate);
      if (checkTopicFit(loadedCandidate).fits) fitted += 1;
    } catch (error) {
      firstError ??= error;
      console.warn(`[feed] ${candidate.title} skipped`, error);
    }
  }

  if (loaded.length === 0 && firstError) throw firstError;
  return loaded;
}

/** Extract, media and trend for one candidate; the expensive calls wait for the free rules. */
async function loadCandidate(
  candidate: FeedCandidate,
  project: string,
  seen: Set<string>,
): Promise<LoadedCandidate | null> {
  const extract = await fetchTopicExtract({ title: candidate.title, project });

  // A redirect and its target resolve to one page: the first copy keeps the slot and the budget.
  if (seen.has(extract.title)) return null;
  seen.add(extract.title);

  const base = {
    title: extract.title,
    namespaceId: extract.namespaceId,
    lead: extract.extract,
    summary: summarizeLead(extract.extract),
    leadImageUrl: extract.leadImageUrl,
    viewsDay: candidate.viewsDay,
    rank: candidate.rank,
  };
  const empty = { views7d: 0, trendPct: 0, hasBaseline: false, daily: [] as DailyViews[] };

  // A page the free rules reject is not saved, so its media and trend are never requested.
  const lead = checkLead({
    namespaceId: extract.namespaceId,
    title: extract.title,
    lead: extract.extract,
  });
  if (!lead.fits) return { ...base, hasUsableMedia: false, leadMedia: null, ...empty };

  // One file is enough: the card shows it, the gallery belongs to the topic page.
  const media = await fetchTopicMedia({
    title: extract.title,
    project,
    limit: 1,
    candidates: MEDIA.countWindow,
    leadImageName: extract.leadImageName,
  });
  if (media.length === 0) return { ...base, hasUsableMedia: false, leadMedia: null, ...empty };

  const trend = await fetchTopicTrend({ title: extract.title, project });

  return {
    ...base,
    hasUsableMedia: true,
    leadMedia: media[0],
    views7d: trend.views7d,
    trendPct: trend.trendPct,
    hasBaseline: trend.hasBaseline,
    daily: trend.daily,
  };
}
