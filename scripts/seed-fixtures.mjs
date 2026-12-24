import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileTitleKey, perArticleTitle, wikiTitleKey } from "../lib/sources/source-keys.mjs";

const project = process.argv[2] ?? process.env.WIKI_PROJECT ?? "ru.wikipedia";
const root = process.cwd();
const cacheDir = join(root, "data", "cache");
const outDir = join(root, "data", "fixtures");
const outFile = join(outDir, `${project}.json`);

/** @typedef {{ key: string, storedAt?: string, body: any }} CacheEntry */
/** @typedef {{ start: string, end: string }} TrendRange */

/** Пересобирает офлайн-снимок из ответов, которые живой запуск оставил в data/cache. */
function readEntries() {
  /** @type {string[]} */
  let names;
  try {
    names = readdirSync(cacheDir);
  } catch {
    throw new Error(`No cache at ${cacheDir}. Run the app in live mode first, then run pnpm fixtures.`);
  }

  /** @type {CacheEntry[]} */
  const entries = [];
  for (const name of names) {
    if (!name.endsWith(".json")) continue;
    try {
      const entry = JSON.parse(readFileSync(join(cacheDir, name), "utf8"));
      if (entry && typeof entry.key === "string" && entry.body !== undefined) entries.push(entry);
    } catch {
      // Битая запись кэша — промах и для читателя, поэтому здесь она пропускается.
    }
  }
  return entries;
}

/** @param {CacheEntry} entry @returns {string | undefined} */
function topDate(entry) {
  const match = /\/metrics\/pageviews\/top\/[^/]+\/[^/]+\/(\d{4})\/(\d{2})\/(\d{2})$/.exec(entry.key);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : undefined;
}

/** @param {CacheEntry} entry @returns {TrendRange | undefined} */
function trendRange(entry) {
  const match =
    /\/metrics\/pageviews\/per-article\/[^/]+\/[^/]+\/[^/]+\/[^/]+\/daily\/(\d{8})\/(\d{8})$/.exec(
      entry.key,
    );
  return match ? { start: match[1], end: match[2] } : undefined;
}

/** @param {CacheEntry} entry @returns {string | undefined} */
function trendTitle(entry) {
  return perArticleTitle(new URL(entry.key).pathname);
}

/** @param {string} compact */
function isoDay(compact) {
  return `${compact.slice(0, 4)}-${compact.slice(4, 6)}-${compact.slice(6, 8)}`;
}

/** @param {string} iso @param {number} delta */
function addDays(iso, delta) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

/** @param {{ storedAt?: string }} candidate @param {{ storedAt?: string } | undefined} current */
function isNewer(candidate, current) {
  return !current || String(candidate.storedAt ?? "") > String(current.storedAt ?? "");
}

/** @template T @param {Map<string, T>} entries @returns {Record<string, T>} */
function sortedObject(entries) {
  return Object.fromEntries(
    [...entries.entries()].sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0)),
  );
}

const entries = readEntries();

/** @type {{ entry: CacheEntry, date: string }[]} */
const tops = [];
for (const entry of entries) {
  if (!entry.key.includes(`/pageviews/top/${project}/`)) continue;
  const date = topDate(entry);
  if (date) tops.push({ entry, date });
}
tops.sort((left, right) => (left.date < right.date ? 1 : left.date > right.date ? -1 : 0));
if (tops.length === 0) {
  throw new Error(`No ranking response for ${project} in ${cacheDir}. Run the app in live mode first.`);
}

/** @type {{ entry: CacheEntry, range: TrendRange }[]} */
const ranges = [];
for (const entry of entries) {
  if (!entry.key.includes(`/per-article/${project}/`)) continue;
  const range = trendRange(entry);
  if (range) ranges.push({ entry, range });
}
ranges.sort((left, right) =>
  left.range.end < right.range.end
    ? 1
    : left.range.end > right.range.end
      ? -1
      : left.range.start < right.range.start
        ? 1
        : left.range.start > right.range.start
          ? -1
          : 0,
);
if (ranges.length === 0) {
  throw new Error(`No trend responses for ${project} in ${cacheDir}. Run the app in live mode first.`);
}

const selectedRange = ranges[0].range;
const capturedOn = addDays(isoDay(selectedRange.end), 1);
const rankingDay = isoDay(selectedRange.end);
const selectedTop = tops.find((item) => item.date === rankingDay) ?? tops[0];
const rankingItem = selectedTop.entry.body?.items?.[0];
if (!rankingItem || !Array.isArray(rankingItem.articles)) {
  throw new Error(`The ranking response for ${selectedTop.date} holds no articles.`);
}
const rankingDate = `${rankingItem.year}-${rankingItem.month}-${rankingItem.day}`;

/** @type {Map<string, CacheEntry>} */
const extracts = new Map();
/** @type {Map<string, CacheEntry>} */
const images = new Map();
/** @type {Map<string, CacheEntry>} */
const trends = new Map();
/** @type {Map<string, { page: any, storedAt?: string }>} */
const imageinfo = new Map();

for (const entry of entries) {
  /** @type {URL} */
  let url;
  try {
    url = new URL(entry.key);
  } catch {
    continue;
  }

  if (url.hostname === `${project}.org` && url.searchParams.get("action") === "query") {
    const prop = url.searchParams.get("prop") ?? "";
    const title = url.searchParams.get("titles");
    if (!title) continue;

    const key = wikiTitleKey(title);
    if (prop.includes("extracts")) {
      if (isNewer(entry, extracts.get(key))) extracts.set(key, entry);
    } else if (prop === "images") {
      if (isNewer(entry, images.get(key))) images.set(key, entry);
    }
    continue;
  }

  if (url.hostname === "commons.wikimedia.org" && url.searchParams.get("prop") === "imageinfo") {
    for (const page of entry.body?.query?.pages ?? []) {
      if (typeof page?.title !== "string") continue;
      const key = fileTitleKey(page.title);
      if (isNewer(entry, imageinfo.get(key))) imageinfo.set(key, { page, storedAt: entry.storedAt });
    }
  }
}

for (const item of ranges) {
  if (item.range.start !== selectedRange.start || item.range.end !== selectedRange.end) continue;
  const title = trendTitle(item.entry);
  if (!title) continue;
  const key = wikiTitleKey(title);
  if (isNewer(item.entry, trends.get(key))) trends.set(key, item.entry);
}

const snapshot = {
  version: 1,
  project,
  capturedOn,
  rankingDate,
  ranking: selectedTop.entry.body,
  extracts: sortedObject(new Map([...extracts].map(([title, entry]) => [title, entry.body]))),
  trends: sortedObject(new Map([...trends].map(([title, entry]) => [title, entry.body]))),
  images: sortedObject(new Map([...images].map(([title, entry]) => [title, entry.body]))),
  imageinfo: {
    pages: [...imageinfo.values()]
      .map((item) => item.page)
      .sort((left, right) => (left.title < right.title ? -1 : left.title > right.title ? 1 : 0)),
  },
};

mkdirSync(outDir, { recursive: true });
const json = `${JSON.stringify(snapshot, null, 2)}\n`;
writeFileSync(outFile, json);

console.log(`[fixtures] ${project}: ranking ${rankingDate}, captured on ${capturedOn}`);
console.log(
  `[fixtures] ${rankingItem.articles.length} ranked articles, ${Object.keys(snapshot.extracts).length} extracts, ` +
    `${Object.keys(snapshot.trends).length} trends, ${Object.keys(snapshot.images).length} image lists, ` +
    `${snapshot.imageinfo.pages.length} imageinfo pages`,
);
console.log(`[fixtures] wrote ${outFile} (${Buffer.byteLength(json)} bytes)`);

