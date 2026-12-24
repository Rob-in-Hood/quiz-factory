import { DEFAULT_WIKI_PROJECT, MEDIA, TOPIC_FEED, type TopicFitReason } from "./consts";
import {
  getSetting,
  listTopics,
  saveFeed,
  setSetting,
  transaction,
  type Topic,
  type TopicInput,
} from "./db/repo";
import { checkLead, checkTopicFit, isExcludedTitle, partitionTopics } from "./sources/fitness";
import {
  assertWikiProject,
  fetchTopicExtract,
  fetchTopicMedia,
  fetchTopicTrend,
  fetchTopPageviews,
} from "./sources/wikimedia";
import type { DailyViews, PageviewsTop, TopicFitInput, TopicMediaItem } from "./types";

/** Одна позиция рейтинга, ради которой стоит сделать запрос: бесплатные правила по названию её уже пропустили. */
export type FeedCandidate = {
  title: string;
  viewsDay: number;
  rank: number;
};

/** Кандидат со всем, что читают правила пригодности и оценка. */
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

/** Что читает экран: сохранённые карточки и дату рейтинга, из которого они пришли. */
export type FeedView = {
  topics: Topic[];
  rankingDate: string | null;
};

/** Ключи, которые лента держит в `settings` для каждого проекта, чтобы при смене проекта не достался возраст чужой ленты. */
const FEED_SETTINGS = {
  rankingDate: (project: string) => `feed_ranking_date:${project}`,
  refreshedAt: (project: string) => `feed_refreshed_at:${project}`,
} as const;

/** `WIKI_PROJECT` попадает в имена хостов, поэтому значение проверяется один раз здесь. */
export function feedProject(): string {
  return assertWikiProject(process.env.WIKI_PROJECT ?? DEFAULT_WIKI_PROJECT);
}

/** Служебные страницы, списки и страницы календаря отсеиваются до того, как потрачен хоть один запрос. */
export function selectCandidates(
  top: PageviewsTop,
  limit: number = TOPIC_FEED.candidates,
): FeedCandidate[] {
  return top.articles
    .filter((article) => !isExcludedTitle(article.title))
    .slice(0, limit)
    .map((article) => ({ title: article.title, viewsDay: article.views, rank: article.rank }));
}

/** Лид обрезается по границе слова: карточка показывает фразу, а не обрывок. */
export function summarizeLead(lead: string, limit: number = TOPIC_FEED.summaryChars): string | null {
  const text = lead.replace(/\s+/g, " ").trim();
  if (text.length === 0) return null;
  if (text.length <= limit) return text;

  const cut = text.slice(0, limit);
  const boundary = cut.lastIndexOf(" ");
  const head = (boundary > 0 ? cut.slice(0, boundary) : cut).replace(/[,;:.–—\-\s]+$/, "");
  return `${head}…`;
}

/** Сохраняет порядок рейтинга: лента — это список Википедии, а не наша собственная оценка. */
export function buildSnapshot(
  candidates: readonly LoadedCandidate[],
  options: { project: string; fetchedAt: string; limit?: number },
): FeedSnapshot {
  const unique = [...new Map(candidates.map((candidate) => [candidate.title, candidate])).values()];
  const { fitted, rejected } = partitionTopics(unique);
  const shown = options.limit === undefined ? fitted : fitted.slice(0, options.limit);

  const topics: TopicInput[] = shown.map((candidate) => ({
    title: candidate.title,
    wikiTitle: candidate.title,
    project: options.project,
    viewsDay: candidate.viewsDay,
    views7d: candidate.views7d,
    trendPct: candidate.trendPct,
    hasBaseline: candidate.hasBaseline,
    rank: candidate.rank,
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

/** Читает рейтинг один раз, собирает всё нужное правилам и сохраняет снимок. */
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

  // Карточки и отметка свежести пишутся вместе: одна отметка скрыла бы устаревший снимок.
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

/** Показывает сохранённый снимок и пересобирает его, только когда тот пропал или устарел. */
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
    // Неудачное обновление оставляет уже имеющиеся карточки; если их нет, ошибка идёт наверх.
    if (stored.length === 0) throw error;
    console.warn("[feed] refresh failed, serving the stored snapshot", error);
    return { topics: stored, rankingDate };
  }

  return {
    topics: listTopics().filter((topic) => topic.project === project),
    rankingDate: getSetting(FEED_SETTINGS.rankingDate(project)) ?? null,
  };
}

/** Шесть часов на снимок; пустой день тоже считается свежим, чтобы его не пересобирать на каждом запросе. */
function isFresh(refreshedAt: string | undefined, now: number): boolean {
  if (refreshedAt === undefined) return false;

  const stored = Date.parse(refreshedAt);
  return Number.isFinite(stored) && now - stored <= TOPIC_FEED.refreshAfterMs;
}

/** Останавливается, когда лента заполнена: каждый лишний кандидат стоит запросов. */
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

/** Выдержка, медиа и тренд для одного кандидата; дорогие вызовы ждут бесплатных правил. */
async function loadCandidate(
  candidate: FeedCandidate,
  project: string,
  seen: Set<string>,
): Promise<LoadedCandidate | null> {
  const extract = await fetchTopicExtract({ title: candidate.title, project });

  // Перенаправление и его цель сводятся к одной странице: первая копия занимает место и бюджет.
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

  // Страница, которую отбрасывают бесплатные правила, не сохраняется, поэтому её медиа и тренд не запрашиваются.
  const lead = checkLead({
    namespaceId: extract.namespaceId,
    title: extract.title,
    lead: extract.extract,
  });
  if (!lead.fits) return { ...base, hasUsableMedia: false, leadMedia: null, ...empty };

  // Достаточно одного файла: карточка показывает его, а галерея принадлежит странице темы.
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
