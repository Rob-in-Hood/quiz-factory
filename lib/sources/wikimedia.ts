import { z } from "zod";
import {
  CACHE_TTL_MS,
  DATA_MODES,
  DEFAULT_WIKI_PROJECT,
  FIXTURE_ERROR_REASONS,
  HTTP,
  MEDIA,
  NOT_PUBLISHED_TTL_MS,
  TREND,
  USER_AGENT,
  WIKIMEDIA,
  WIKIMEDIA_ERROR_KINDS,
  type WikimediaErrorKind,
} from "../consts";
import type {
  DailyViews,
  PageviewsTop,
  TopicExtract,
  TopicMediaItem,
  TopicTrend,
} from "../types";
import { readCache, writeCache } from "./cache";
import { FixtureError, dataMode, fixtureBody, fixtureToday } from "./fixtures";
import { hostOf, refused, withSlot } from "./throttle";
import {
  fileTitleKey,
  imageInfoSchema,
  isCandidateFile,
  isUsableMedia,
  leadFileTitle,
  mapMediaItem,
  rankMedia,
  toCommonsTitle,
  type ImageInfoPage,
} from "./media";

const WIKI_PROJECT =
  /^[a-z][a-z-]*\.(wikipedia|wiktionary|wikisource|wikibooks|wikinews|wikiversity|wikiquote|wikivoyage)$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** `kind` picks the message and `retryable` answers whether a Retry button may help. */
export class WikimediaError extends Error {
  readonly url: string;
  readonly kind: WikimediaErrorKind;
  readonly status: number | undefined;
  readonly retryable: boolean;
  readonly retryAfterMs: number | undefined;

  constructor(
    message: string,
    options: {
      url: string;
      kind: WikimediaErrorKind;
      retryable: boolean;
      status?: number;
      retryAfterMs?: number;
      cause?: unknown;
    },
  ) {
    super(message, { cause: options.cause });
    this.name = "WikimediaError";
    this.url = options.url;
    this.kind = options.kind;
    this.status = options.status;
    this.retryable = options.retryable;
    this.retryAfterMs = options.retryAfterMs;
  }
}
async function requestJson<T>(
  schema: z.ZodType<T>,
  url: string,
  ttlMs: number,
  options: { patienceMs?: number } = {},
): Promise<T> {
  if (fixtureRequested(url)) {
    try {
      return parseResponse(schema, fixtureBody(url), url);
    } catch (error) {
      throw fixtureFailure(error, url);
    }
  }

  const cached = readCached(schema, url, ttlMs);
  if (cached !== undefined) return cached;

  const host = hostOf(url);
  const patience = options.patienceMs ?? HTTP.maxRetryAfterMs;
  let lastError: WikimediaError | undefined;

  for (let attempt = 0; attempt <= HTTP.retries; attempt += 1) {
    try {
      const body = await withSlot(host, patience, () => fetchJson(url));
      const parsed = parseResponse(schema, body, url);
      writeCached(url, parsed);
      return parsed;
    } catch (error) {
      lastError = toWikimediaError(error, url);
      if (lastError.status === 429) refused(host, retryDelayMs(attempt, lastError.retryAfterMs));
      if (!lastError.retryable || attempt === HTTP.retries) break;
    }
  }

  if (lastError) throw lastError;
  throw new WikimediaError(`Request to ${url} failed`, {
    url,
    kind: WIKIMEDIA_ERROR_KINDS.network,
    retryable: false,
  });
}

function fixtureRequested(url: string): boolean {
  try {
    return dataMode() === DATA_MODES.fixtures;
  } catch (error) {
    throw fixtureFailure(error, url);
  }
}

function parseResponse<T>(schema: z.ZodType<T>, body: unknown, url: string): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    // The same body would come back, so a schema mismatch is not retried.
    throw new WikimediaError(`Unexpected response from ${url}`, {
      url,
      kind: WIKIMEDIA_ERROR_KINDS.schema,
      retryable: false,
      cause: parsed.error,
    });
  }
  return parsed.data;
}

function fixtureFailure(error: unknown, context?: string): WikimediaError {
  const fixture = toFixtureError(error);
  const where = context ? ` for ${context}` : "";
  return new WikimediaError(`Fixture lookup failed${where}: ${fixture.message}`, {
    url: context ?? "fixtures",
    kind: WIKIMEDIA_ERROR_KINDS.config,
    retryable: false,
    cause: fixture,
  });
}

function toFixtureError(error: unknown): FixtureError {
  if (error instanceof FixtureError) return error;
  if (error instanceof WikimediaError && error.kind === WIKIMEDIA_ERROR_KINDS.schema) {
    return new FixtureError(
      "the snapshot body does not match the expected response shape",
      FIXTURE_ERROR_REASONS.schema,
    );
  }
  return new FixtureError(
    error instanceof Error ? error.message : String(error),
    FIXTURE_ERROR_REASONS.config,
  );
}

function readCached<T>(schema: z.ZodType<T>, url: string, ttlMs: number): T | undefined {
  let body: unknown;
  try {
    body = readCache(url, ttlMs);
  } catch (error) {
    throw new WikimediaError(`The cache for ${url} is not readable: ${errorMessage(error)}`, {
      url,
      kind: WIKIMEDIA_ERROR_KINDS.cache,
      retryable: false,
      cause: error,
    });
  }

  if (body === undefined) return undefined;

  const parsed = schema.safeParse(body);
  return parsed.success ? parsed.data : undefined;
}

/** A broken cache directory stops the call on purpose: silence would hide it. */
function writeCached(url: string, body: unknown): void {
  try {
    writeCache(url, body);
  } catch (error) {
    throw new WikimediaError(`The response from ${url} is not cached: ${errorMessage(error)}`, {
      url,
      kind: WIKIMEDIA_ERROR_KINDS.cache,
      retryable: false,
      cause: error,
    });
  }
}

async function fetchJson(url: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { "user-agent": USER_AGENT, accept: "application/json" },
      signal: AbortSignal.timeout(HTTP.timeoutMs),
      cache: "no-store",
    });
  } catch (error) {
    throw new WikimediaError(`No response from ${url} within ${HTTP.timeoutMs} ms`, {
      url,
      kind: WIKIMEDIA_ERROR_KINDS.timeout,
      retryable: true,
      cause: error,
    });
  }

  if (!response.ok) {
    throw new WikimediaError(`HTTP ${response.status} from ${url}`, {
      url,
      kind: WIKIMEDIA_ERROR_KINDS.http,
      status: response.status,
      retryable: isRetryableStatus(response.status),
      retryAfterMs: parseRetryAfter(response.headers.get("retry-after")),
    });
  }

  try {
    return (await response.json()) as unknown;
  } catch (error) {
    throw new WikimediaError(`The response from ${url} is not JSON`, {
      url,
      kind: WIKIMEDIA_ERROR_KINDS.schema,
      retryable: true,
      cause: error,
    });
  }
}

function toWikimediaError(error: unknown, url: string): WikimediaError {
  if (error instanceof WikimediaError) return error;
  return new WikimediaError(`Request to ${url} failed: ${errorMessage(error)}`, {
    url,
    kind: WIKIMEDIA_ERROR_KINDS.network,
    retryable: true,
    cause: error,
  });
}

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;

  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;

  const date = Date.parse(value);
  if (!Number.isFinite(date)) return undefined;
  return Math.max(0, date - Date.now());
}

/** How long to stay off the host: the server's own number, or an exponential backoff without one. */
export function retryDelayMs(attempt: number, retryAfterMs: number | undefined): number {
  if (retryAfterMs === undefined) return HTTP.backoffMs * 2 ** attempt;
  return retryAfterMs;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

const notPublished = new Map<string, number>();

function isNotPublished(url: string): boolean {
  const probedAt = notPublished.get(url);
  if (probedAt === undefined) return false;
  if (Date.now() - probedAt <= NOT_PUBLISHED_TTL_MS) return true;
  notPublished.delete(url);
  return false;
}

function rememberNotPublished(url: string): void {
  notPublished.set(url, Date.now());
}

const topSchema = z.object({
  items: z.array(
    z.object({
      project: z.string(),
      year: z.string(),
      month: z.string(),
      day: z.string(),
      articles: z.array(z.object({ article: z.string(), views: z.number(), rank: z.number() })),
    }),
  ),
});

export async function fetchTopPageviews(
  options: { project?: string; date?: string } = {},
): Promise<PageviewsTop> {
  const project = assertWikiProject(options.project ?? DEFAULT_WIKI_PROJECT);
  const dates = options.date ? [assertIsoDate(options.date, "date")] : recentDates(WIKIMEDIA.topDateAttempts);

  let lastError: WikimediaError | undefined;

  for (const date of dates) {
    const url = topUrl(project, date);
    if (isNotPublished(url)) {
      lastError = unpublishedRanking(url, project);
      continue;
    }

    try {
      const body = await requestJson(topSchema, url, CACHE_TTL_MS.top);
      const top = mapTopArticles(body, project, date);
      if (top) return top;
      rememberNotPublished(url);
      lastError = unpublishedRanking(url, project);
    } catch (error) {
      const wikiError = toWikimediaError(error, url);
      if (wikiError.status !== 404) throw wikiError;
      rememberNotPublished(url);
      lastError = wikiError;
    }
  }

  throw lastError ?? unpublishedRanking(WIKIMEDIA.restBase, project);
}

/** A missing day is a retryable state, not a broken request: the ranking appears later. */
function unpublishedRanking(url: string, project: string): WikimediaError {
  return new WikimediaError(`No ranking for ${project} is published yet`, {
    url,
    kind: WIKIMEDIA_ERROR_KINDS.missing,
    retryable: true,
  });
}

function mapTopArticles(
  body: z.infer<typeof topSchema>,
  project: string,
  requestedDate: string,
): PageviewsTop | null {
  const item = body.items[0];
  if (!item) return null;

  const articles = item.articles
    .filter((article) => article.views > 0)
    .sort((left, right) => left.rank - right.rank)
    .map((article) => ({ title: article.article, views: article.views, rank: article.rank }));

  return { date: payloadDate(item) ?? requestedDate, project, articles };
}

/** The label must match the data, so the payload date wins over the requested one. */
function payloadDate(item: { year: string; month: string; day: string }): string | undefined {
  const date = `${item.year}-${item.month}-${item.day}`;
  return ISO_DATE.test(date) ? date : undefined;
}

const perArticleSchema = z.object({
  items: z.array(z.object({ timestamp: z.string(), views: z.number() })),
});

export async function fetchDailyViews(options: {
  title: string;
  start: string;
  end: string;
  project?: string;
}): Promise<DailyViews[]> {
  const project = assertWikiProject(options.project ?? DEFAULT_WIKI_PROJECT);
  const start = assertIsoDate(options.start, "start");
  const end = assertIsoDate(options.end, "end");
  const url =
    `${WIKIMEDIA.restBase}/per-article/${encodeURIComponent(project)}/${WIKIMEDIA.access}/${WIKIMEDIA.agent}/` +
    `${encodeURIComponent(options.title)}/daily/${compactDate(start)}/${compactDate(end)}`;

  try {
    const body = await requestJson(perArticleSchema, url, CACHE_TTL_MS.trend);
    return fillMissingDays(mapDailyViews(body), start, end);
  } catch (error) {
    const wikiError = toWikimediaError(error, url);
    if (wikiError.status === 404) return fillMissingDays([], start, end); // no statistics yet
    throw wikiError;
  }
}

function mapDailyViews(body: z.infer<typeof perArticleSchema>): DailyViews[] {
  const viewsByDate = new Map<string, number>();

  for (const item of body.items) {
    const date = isoDateFromTimestamp(item.timestamp);
    if (!date) continue;
    viewsByDate.set(date, (viewsByDate.get(date) ?? 0) + item.views);
  }

  return [...viewsByDate.entries()]
    .map(([date, views]) => ({ date, views }))
    .sort((left, right) => left.date.localeCompare(right.date));
}

/** A missing day is zero views, not a shifted window: the trend compares whole days. */
function fillMissingDays(days: DailyViews[], start: string, end: string): DailyViews[] {
  const viewsByDate = new Map(days.map((day) => [day.date, day.views]));
  const filled: DailyViews[] = [];

  for (let date = start; date <= end && filled.length < TREND.maxFilledDays; date = addDays(date, 1)) {
    filled.push({ date, views: viewsByDate.get(date) ?? 0 });
  }

  return filled;
}

/** `mean(last 3 days) / mean(previous week) − 1`; the series is sorted here. */
export function computeTrend(daily: DailyViews[]): TopicTrend {
  const sorted = [...daily].sort((left, right) => left.date.localeCompare(right.date));
  const window = sorted.slice(-TREND.windowDays);
  const split = Math.max(0, window.length - TREND.recentDays);
  const recent = window.slice(split);
  const previousWeek = window.slice(0, split);

  const recentMean = mean(recent.map((day) => day.views));
  const previousWeekMean = mean(previousWeek.map((day) => day.views));
  const hasBaseline = previousWeek.length > 0 && previousWeekMean > 0;

  return {
    views7d: sum(window.slice(-TREND.weekDays).map((day) => day.views)),
    trendPct: hasBaseline ? round(recentMean / previousWeekMean - 1, TREND.pctPrecision) : 0,
    hasBaseline,
    recentMean: round(recentMean, 1),
    previousWeekMean: round(previousWeekMean, 1),
    daily: window,
  };
}

export async function fetchTopicTrend(options: {
  title: string;
  project?: string;
  today?: string;
}): Promise<TopicTrend> {
  const today = assertIsoDate(options.today ?? trendToday(options.project), "today");
  const daily = await fetchDailyViews({
    title: options.title,
    project: options.project,
    start: addDays(today, -TREND.windowDays),
    end: addDays(today, -1),
  });

  return computeTrend(daily);
}

/** The snapshot date replaces today in fixture mode, so the trend window matches the capture. */
function trendToday(project: string | undefined): string {
  try {
    if (dataMode() === DATA_MODES.live) return isoDate(new Date());
    return fixtureToday(project);
  } catch (error) {
    throw fixtureFailure(error);
  }
}

const extractSchema = z.object({
  query: z.object({
    pages: z.array(
      z.object({
        title: z.string(),
        ns: z.number(),
        missing: z.boolean().optional(),
        description: z.string().nullish(),
        extract: z.string().optional(),
        fullurl: z.string().optional(),
        pageimage: z.string().optional(),
        thumbnail: z.object({ source: z.string() }).optional(),
      }),
    ),
  }),
});

export async function fetchTopicExtract(options: {
  title: string;
  project?: string;
  full?: boolean;
}): Promise<TopicExtract> {
  const project = assertWikiProject(options.project ?? DEFAULT_WIKI_PROJECT);
  const url = actionUrl(wikiHost(project), {
    action: "query",
    format: "json",
    formatversion: "2",
    prop: "extracts|pageimages|description|info",
    inprop: "url",
    piprop: "thumbnail|name",
    pithumbsize: "800",
    explaintext: "1",
    redirects: "1",
    titles: options.title,
    ...(options.full ? {} : { exintro: "1" }),
  });

  const body = await requestJson(extractSchema, url, CACHE_TTL_MS.extract);
  const page = body.query.pages[0];

  if (!page || page.missing) {
    throw new WikimediaError(`The article "${options.title}" does not exist in ${project}`, {
      url,
      kind: WIKIMEDIA_ERROR_KINDS.missing,
      retryable: false,
    });
  }

  return {
    title: page.title,
    namespaceId: page.ns,
    description: page.description ?? null,
    extract: (page.extract ?? "").trim(),
    url: page.fullurl ?? articleUrl(project, page.title),
    leadImageUrl: page.thumbnail?.source ?? null,
    leadImageName: page.pageimage ?? null,
  };
}

const imagesSchema = z.object({
  query: z.object({
    pages: z.array(
      z.object({
        title: z.string(),
        images: z.array(z.object({ title: z.string(), ns: z.number() })).optional(),
      }),
    ),
  }),
});

/** Licenses and authors come from Commons: a file hosted only on Wikipedia has no verifiable source. */
export async function fetchTopicMedia(options: {
  title: string;
  project?: string;
  limit?: number;
  /** How many files are asked for; the feed passes one chunk because it only needs a count. */
  candidates?: number;
  leadImageName?: string | null;
}): Promise<TopicMediaItem[]> {
  const project = assertWikiProject(options.project ?? DEFAULT_WIKI_PROJECT);
  const limit = Math.min(Math.max(options.limit ?? MEDIA.limit, 1), MEDIA.candidates);
  const window = Math.min(Math.max(options.candidates ?? MEDIA.candidates, 1), MEDIA.candidates);
  const leadTitle = leadFileTitle(options.leadImageName);

  const images = await requestJson(
    imagesSchema,
    imagesUrl(project, options.title),
    CACHE_TTL_MS.media,
  );
  const candidates = candidateTitles(images.query.pages[0]?.images ?? [], leadTitle, window);
  if (candidates.length === 0) return [];

  const pages = await fetchImageInfo(candidates);
  const items = pages
    .map((page) => mapMediaItem(page, leadTitle))
    .filter((item): item is TopicMediaItem => item !== null)
    .filter(isUsableMedia);

  return rankMedia(items, options.title, leadTitle).slice(0, limit);
}

/** The lead file is kept before the window, otherwise the article portrait is never fetched. */
function candidateTitles(
  images: { title: string; ns: number }[],
  leadTitle: string | null,
  window: number,
): string[] {
  const files = images
    .filter((image) => isCandidateFile(image.title))
    .map((image) => toCommonsTitle(image.title));

  const ordered = leadTitle ? [leadTitle, ...files] : files;
  return uniqueFileTitles(ordered).slice(0, window);
}

function uniqueFileTitles(titles: string[]): string[] {
  const seen = new Set<string>();

  return titles.filter((title) => {
    const key = fileTitleKey(title);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function fetchImageInfo(titles: string[]): Promise<ImageInfoPage[]> {
  const requests = chunked(titles, MEDIA.imageInfoChunk).map((chunk) => {
    const url = imageInfoUrl(chunk);
    return { url, body: requestJson(imageInfoSchema, url, CACHE_TTL_MS.media) };
  });

  const settled = await Promise.allSettled(requests.map((request) => request.body));
  const pages: ImageInfoPage[] = [];
  let firstError: WikimediaError | undefined;

  settled.forEach((outcome, index) => {
    if (outcome.status === "fulfilled") {
      pages.push(...outcome.value.query.pages);
    } else {
      firstError ??= toWikimediaError(outcome.reason, requests[index].url);
    }
  });

  // One failed chunk costs a few files, not the whole gallery.
  if (pages.length === 0 && firstError) throw firstError;
  return pages;
}

/** The project reaches URLs and host names, so it is checked once here. */
export function assertWikiProject(project: string): string {
  if (!WIKI_PROJECT.test(project)) {
    throw new WikimediaError(`Unsupported wiki project: ${project}`, {
      url: project,
      kind: WIKIMEDIA_ERROR_KINDS.config,
      retryable: false,
    });
  }

  return project;
}

function assertIsoDate(iso: string, field: string): string {
  if (!ISO_DATE.test(iso)) {
    throw new WikimediaError(`Expected an ISO date in "${field}", received: ${iso}`, {
      url: iso,
      kind: WIKIMEDIA_ERROR_KINDS.config,
      retryable: false,
    });
  }

  return iso;
}

function wikiHost(project: string): string {
  return `${assertWikiProject(project)}.org`;
}

function imagesUrl(project: string, title: string): string {
  return actionUrl(wikiHost(project), {
    action: "query",
    format: "json",
    formatversion: "2",
    prop: "images",
    imlimit: "50",
    redirects: "1",
    titles: title,
  });
}

function imageInfoUrl(titles: string[]): string {
  return actionUrl(WIKIMEDIA.commonsHost, {
    action: "query",
    format: "json",
    formatversion: "2",
    prop: "imageinfo",
    iiprop: "url|mime|size|extmetadata",
    iiurlwidth: "800",
    iiextmetadatafilter: "LicenseShortName|LicenseUrl|Artist|ImageDescription",
    titles: titles.join("|"),
  });
}

function topUrl(project: string, date: string): string {
  return `${WIKIMEDIA.restBase}/top/${encodeURIComponent(project)}/${WIKIMEDIA.access}/${topDatePath(date)}`;
}

function actionUrl(host: string, params: Record<string, string>): string {
  return `https://${host}/w/api.php?${new URLSearchParams(params).toString()}`;
}

function articleUrl(project: string, title: string): string {
  return `https://${project}.org/wiki/${encodeURIComponent(title.replaceAll(" ", "_"))}`;
}

function chunked<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(iso: string, delta: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return isoDate(date);
}

/** The ranking appears a few hours after midnight, so the feed starts from yesterday. */
function recentDates(count: number, today: string = isoDate(new Date())): string[] {
  return Array.from({ length: count }, (_, index) => addDays(today, -(index + 1)));
}

function compactDate(iso: string): string {
  return iso.replaceAll("-", "");
}

function topDatePath(iso: string): string {
  return iso.replaceAll("-", "/");
}

function isoDateFromTimestamp(timestamp: string): string | undefined {
  const match = /^(\d{4})(\d{2})(\d{2})/.exec(timestamp);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : undefined;
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function mean(values: number[]): number {
  return values.length === 0 ? 0 : sum(values) / values.length;
}

function round(value: number, precision: number): number {
  const factor = 10 ** precision;
  return Math.round(value * factor) / factor;
}
