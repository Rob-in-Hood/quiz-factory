import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  DATA_MODES,
  DEFAULT_DATA_MODE,
  DEFAULT_WIKI_PROJECT,
  FIXTURE_ERROR_REASONS,
  FIXTURES_DIR,
  type DataMode,
  type FixtureErrorReason,
} from "../consts";
import { fileTitleKey, perArticleTitle, wikiTitleKey } from "./source-keys.mjs";

const SNAPSHOT_VERSION = 1;
const WIKI_HOST =
  /^([a-z][a-z-]*\.(?:wikipedia|wiktionary|wikisource|wikibooks|wikinews|wikiversity|wikiquote|wikivoyage))\.org$/;
const PAGEVIEWS_PROJECT = /\/metrics\/pageviews\/(?:top|per-article)\/([^/]+)\//;

/** The offline snapshot: raw API responses captured by `scripts/seed-fixtures.mjs`. */
export type FixtureSnapshot = {
  version: number;
  project: string;
  /** The day the live run treated as today; the trend window is frozen to it. */
  capturedOn: string;
  rankingDate: string;
  ranking: unknown;
  extracts: Record<string, unknown>;
  trends: Record<string, unknown>;
  images: Record<string, unknown>;
  imageinfo: { pages: unknown[] };
};

/** A fixture failure is a setup problem: the same snapshot will not fix itself on retry. */
export class FixtureError extends Error {
  readonly reason: FixtureErrorReason;

  constructor(message: string, reason: FixtureErrorReason) {
    super(message);
    this.name = "FixtureError";
    this.reason = reason;
  }
}

type SnapshotIndex = {
  extracts: Map<string, unknown>;
  trends: Map<string, unknown>;
  images: Map<string, unknown>;
  imageinfo: Map<string, unknown>;
};

const snapshots = new Map<string, FixtureSnapshot>();
const indexes = new WeakMap<FixtureSnapshot, SnapshotIndex>();

export function dataMode(): DataMode {
  const value = process.env.DATA_MODE ?? DEFAULT_DATA_MODE;
  if (value !== DATA_MODES.live && value !== DATA_MODES.fixtures) {
    throw new FixtureError(
      `Unsupported DATA_MODE "${value}": use "${DATA_MODES.live}" or "${DATA_MODES.fixtures}"`,
      FIXTURE_ERROR_REASONS.config,
    );
  }
  return value;
}

function configuredProject(): string {
  return process.env.WIKI_PROJECT ?? DEFAULT_WIKI_PROJECT;
}

export function fixturePath(project: string, root: string = process.cwd()): string {
  return resolve(root, FIXTURES_DIR, `${project}.json`);
}

export function readFixtureSnapshot(project: string, root: string = process.cwd()): FixtureSnapshot {
  const path = fixturePath(project, root);
  const cached = snapshots.get(path);
  if (cached) return cached;

  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch (error) {
    throw new FixtureError(
      `The fixture snapshot at ${path} is not readable: ${message(error)}`,
      FIXTURE_ERROR_REASONS.file,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new FixtureError(
      `The fixture snapshot at ${path} is not JSON: ${message(error)}`,
      FIXTURE_ERROR_REASONS.schema,
    );
  }

  if (!isSnapshot(parsed)) {
    throw new FixtureError(
      `The fixture snapshot at ${path} has an unsupported shape`,
      FIXTURE_ERROR_REASONS.schema,
    );
  }
  snapshots.set(path, parsed);
  return parsed;
}

function isSnapshot(value: unknown): value is FixtureSnapshot {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<FixtureSnapshot>;
  const imageinfo = candidate.imageinfo;
  return (
    candidate.version === SNAPSHOT_VERSION &&
    typeof candidate.project === "string" &&
    typeof candidate.capturedOn === "string" &&
    typeof candidate.rankingDate === "string" &&
    candidate.ranking !== undefined &&
    isRecord(candidate.extracts) &&
    isRecord(candidate.trends) &&
    isRecord(candidate.images) &&
    isRecord(imageinfo) &&
    Array.isArray(imageinfo.pages)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** In fixture mode the snapshot's capture day replaces today, so trend windows stay fixed. */
export function fixtureToday(project: string = configuredProject()): string {
  return readFixtureSnapshot(project).capturedOn;
}

/** Returns the raw body for a source URL, or throws when the snapshot cannot answer it. */
export function fixtureBody(url: string): unknown {
  const parsed = parseFixtureUrl(url);
  const project = projectFromUrl(parsed) ?? configuredProject();
  const snapshot = readFixtureSnapshot(project);
  const body = resolveFixture(snapshot, parsed.toString());
  if (body === undefined) {
    throw new FixtureError(
      `The fixture snapshot for ${project} has no response for ${url}`,
      FIXTURE_ERROR_REASONS.missing,
    );
  }
  return body;
}

export function resolveFixture(snapshot: FixtureSnapshot, url: string): unknown | undefined {
  const parsed = parseFixtureUrl(url);
  return pageviewsFixture(snapshot, parsed) ?? actionFixture(snapshot, parsed);
}

function parseFixtureUrl(url: string): URL {
  try {
    return new URL(url);
  } catch {
    throw new FixtureError(`Invalid URL: ${url}`, FIXTURE_ERROR_REASONS.config);
  }
}

function pageviewsFixture(snapshot: FixtureSnapshot, url: URL): unknown | undefined {
  if (url.pathname.includes("/metrics/pageviews/top/")) {
    const project = matchProject(url.pathname, /\/metrics\/pageviews\/top\/([^/]+)\//);
    return project === snapshot.project ? snapshot.ranking : undefined;
  }

  if (url.pathname.includes("/metrics/pageviews/per-article/")) {
    const project = matchProject(url.pathname, /\/metrics\/pageviews\/per-article\/([^/]+)\//);
    if (project !== snapshot.project) return undefined;
    const title = perArticleTitle(url.pathname);
    return title === undefined ? undefined : indexOf(snapshot).trends.get(wikiTitleKey(title));
  }

  return undefined;
}

function actionFixture(snapshot: FixtureSnapshot, url: URL): unknown | undefined {
  const host = url.hostname;
  const isProjectHost = host === `${snapshot.project}.org`;
  if (!isProjectHost && host !== "commons.wikimedia.org") return undefined;
  if (url.searchParams.get("action") !== "query") return undefined;

  const prop = url.searchParams.get("prop") ?? "";
  const titles = url.searchParams.get("titles");
  if (!titles) return undefined;

  const index = indexOf(snapshot);
  if (prop.includes("extracts")) return index.extracts.get(wikiTitleKey(titles));
  if (prop === "images") return index.images.get(wikiTitleKey(titles));

  if (prop === "imageinfo") {
    const pages = titles
      .split("|")
      .map((title) => index.imageinfo.get(fileTitleKey(title)))
      .filter((page): page is unknown => page !== undefined);
    return pages.length === 0 ? undefined : { query: { pages } };
  }

  return undefined;
}

function indexOf(snapshot: FixtureSnapshot): SnapshotIndex {
  const cached = indexes.get(snapshot);
  if (cached) return cached;

  const extracts = new Map<string, unknown>();
  addBodies(extracts, snapshot.extracts, responseTitle);
  const images = new Map<string, unknown>();
  addBodies(images, snapshot.images, responseTitle);
  const trends = new Map<string, unknown>();
  for (const [title, body] of Object.entries(snapshot.trends)) {
    trends.set(wikiTitleKey(title), body);
  }
  const imageinfo = new Map<string, unknown>();
  for (const page of snapshot.imageinfo.pages) {
    const title = imageinfoTitle(page);
    if (title) imageinfo.set(fileTitleKey(title), page);
  }

  const index = { extracts, trends, images, imageinfo };
  indexes.set(snapshot, index);
  return index;
}

function addBodies(
  map: Map<string, unknown>,
  bodies: Record<string, unknown>,
  pageTitle: (body: unknown) => string | undefined,
): void {
  for (const [title, body] of Object.entries(bodies)) {
    map.set(wikiTitleKey(title), body);
    const canonical = pageTitle(body);
    if (canonical) map.set(wikiTitleKey(canonical), body);
  }
}

function responseTitle(body: unknown): string | undefined {
  if (!isRecord(body)) return undefined;
  const query = body.query;
  if (!isRecord(query) || !Array.isArray(query.pages)) return undefined;
  const page = query.pages[0];
  if (!isRecord(page) || typeof page.title !== "string") return undefined;
  return page.title;
}

function imageinfoTitle(page: unknown): string | undefined {
  if (!isRecord(page) || typeof page.title !== "string") return undefined;
  return page.title;
}

function projectFromUrl(url: URL): string | undefined {
  const pageviews = PAGEVIEWS_PROJECT.exec(url.pathname);
  if (pageviews) return decodeURIComponent(pageviews[1]);
  return WIKI_HOST.exec(url.host)?.[1];
}

function matchProject(pathname: string, pattern: RegExp): string | undefined {
  const match = pattern.exec(pathname);
  return match ? decodeURIComponent(match[1]) : undefined;
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

