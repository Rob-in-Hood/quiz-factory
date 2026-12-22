import {
  FACT_SECTIONS,
  FACT_TYPES,
  TOPIC_SOURCE_KINDS,
  type FactType,
  type TopicSourceKind,
} from "../consts";
import type { DailyViews, FactCandidate, TopicMediaItem } from "../types";
import { getDb } from "./client";

export type TopicInput = {
  title: string;
  wikiTitle: string;
  project: string;
  viewsDay: number;
  views7d: number;
  trendPct: number;
  /** `computeTrend`'s flag: without a previous week a percentage would read as no change. */
  hasBaseline: boolean;
  rank: number | null;
  /** The series the sparkline draws; a stored percentage cannot be expanded back into days. */
  daily: DailyViews[];
  summary: string | null;
  leadImageUrl: string | null;
  /** The file the card shows: a usable Commons file, so its licence and author are known. */
  leadMedia: TopicMediaItem | null;
  fetchedAt: string;
};

export type Topic = TopicInput & { id: number };

const TOPIC_COLUMNS = `id, title, wiki_title, project, views_day, views_7d, trend_pct, rank,
  summary, lead_image_url, lead_media_json, fetched_at, has_baseline, daily_json`;

let transactionDepth = 0;

/**
 * Runs `work` in a transaction. Nested calls use savepoints, so a helper may open
 * its own transaction without knowing whether a caller already opened one.
 */
export function transaction<T>(work: () => T): T {
  const db = getDb();
  const savepoint = `qf_${transactionDepth}`;
  const nested = transactionDepth > 0;

  db.exec(nested ? `SAVEPOINT ${savepoint}` : "BEGIN");
  transactionDepth += 1;
  try {
    const result = work();
    db.exec(nested ? `RELEASE ${savepoint}` : "COMMIT");
    return result;
  } catch (error) {
    if (nested) {
      db.exec(`ROLLBACK TO ${savepoint}`);
      db.exec(`RELEASE ${savepoint}`);
    } else {
      db.exec("ROLLBACK");
    }
    throw error;
  } finally {
    transactionDepth -= 1;
  }
}

export function getSetting(key: string): string | undefined {
  const row = getDb().prepare("SELECT value FROM settings WHERE key = ?").get(key);
  return row ? asText(row.value) : undefined;
}

export function setSetting(key: string, value: string): void {
  getDb()
    .prepare(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    )
    .run(key, value);
}

export function listSettings(): Record<string, string> {
  const rows = getDb().prepare("SELECT key, value FROM settings ORDER BY key").all();
  return Object.fromEntries(rows.map((row) => [asText(row.key), asText(row.value)]));
}

/** The feed follows the daily ranking of the wiki; a shared place is ordered by the week's views. */
export function listTopics(): Topic[] {
  return getDb()
    .prepare(
      `SELECT ${TOPIC_COLUMNS} FROM topics
       ORDER BY rank IS NULL, rank ASC, views_7d DESC, title ASC`,
    )
    .all()
    .map(mapTopic);
}

export function getTopic(id: number): Topic | undefined {
  const row = getDb().prepare(`SELECT ${TOPIC_COLUMNS} FROM topics WHERE id = ?`).get(id);
  return row ? mapTopic(row) : undefined;
}

export function upsertTopic(input: TopicInput): Topic {
  const row = getDb()
    .prepare(
      `INSERT INTO topics (title, wiki_title, project, views_day, views_7d, trend_pct, rank,
         summary, lead_image_url, lead_media_json, fetched_at, has_baseline, daily_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (project, wiki_title) DO UPDATE SET
         title = excluded.title,
         views_day = excluded.views_day,
         views_7d = excluded.views_7d,
         trend_pct = excluded.trend_pct,
         rank = excluded.rank,
         summary = excluded.summary,
         lead_image_url = excluded.lead_image_url,
         lead_media_json = excluded.lead_media_json,
         fetched_at = excluded.fetched_at,
         has_baseline = excluded.has_baseline,
         daily_json = excluded.daily_json
       RETURNING ${TOPIC_COLUMNS}`,
    )
    .get(
      input.title,
      input.wikiTitle,
      input.project,
      input.viewsDay,
      input.views7d,
      input.trendPct,
      input.rank,
      input.summary,
      input.leadImageUrl,
      JSON.stringify(input.leadMedia),
      input.fetchedAt,
      input.hasBaseline ? 1 : 0,
      JSON.stringify(input.daily),
    );

  if (!row) {
    throw new Error(`Topic was not saved: ${input.project}/${input.wikiTitle}`);
  }
  return mapTopic(row);
}

/** Stores a snapshot; a topic that left the ranking leaves the feed too, and an empty day clears it. */
export function saveFeed(project: string, topics: TopicInput[]): Topic[] {
  return transaction(() => {
    const saved = topics.map(upsertTopic);
    const db = getDb();

    if (saved.length === 0) {
      db.prepare("DELETE FROM topics WHERE project = ?").run(project);
      return saved;
    }

    const placeholders = saved.map(() => "?").join(", ");
    db.prepare(`DELETE FROM topics WHERE project = ? AND id NOT IN (${placeholders})`).run(
      project,
      ...saved.map((topic) => topic.id),
    );

    return saved;
  });
}

/** One place a fact or a question may point at: the article itself or the Commons page of a file. */
export type TopicSourceInput = {
  kind: TopicSourceKind;
  title: string;
  url: string;
  /** Short quote a screen shows next to the link. */
  snippet: string | null;
  author: string | null;
  license: string | null;
};

export type TopicSource = TopicSourceInput & {
  id: number;
  topicId: number;
  fetchedAt: string;
};

/** A gallery file: the licence, the author and the file page are what the credit needs. */
export type TopicMediaInput = {
  /** Place in the gallery: stored with the file, so a new lead file moves to the front. */
  position: number;
  filePageUrl: string;
  thumbUrl: string;
  license: string | null;
  author: string | null;
  caption: string | null;
};

export type TopicMedia = TopicMediaInput & {
  id: number;
  sourceId: number | null;
};

const SOURCE_COLUMNS = "id, topic_id, kind, title, url, snippet, author, license, fetched_at";
const MEDIA_COLUMNS =
  "id, topic_id, source_id, file_page_url, thumb_url, license, author, caption, position";

/** The article first, then Commons: the article is the source of the facts, the files support it. */
export function listTopicSources(topicId: number): TopicSource[] {
  return getDb()
    .prepare(
      `SELECT ${SOURCE_COLUMNS} FROM topic_sources WHERE topic_id = ?
       ORDER BY kind = 'commons', id`,
    )
    .all(topicId)
    .map(mapSource);
}

/** The gallery keeps the place the ranking gave each file: a new lead file takes the first place. */
export function listTopicMedia(topicId: number): TopicMedia[] {
  return getDb()
    .prepare(`SELECT ${MEDIA_COLUMNS} FROM topic_media WHERE topic_id = ? ORDER BY position, id`)
    .all(topicId)
    .map(mapMedia);
}

/** Replaces the sources of a topic; a source of the same kind keeps its id, so a question keeps pointing at it. */
export function saveTopicSources(
  topicId: number,
  sources: readonly TopicSourceInput[],
  fetchedAt: string,
): TopicSource[] {
  // One transaction, so a reader never sees the list half replaced.
  return transaction(() => replaceTopicSources(topicId, sources, fetchedAt));
}

function replaceTopicSources(
  topicId: number,
  sources: readonly TopicSourceInput[],
  fetchedAt: string,
): TopicSource[] {
  const db = getDb();

  if (sources.length === 0) {
    db.prepare("DELETE FROM topic_sources WHERE topic_id = ?").run(topicId);
    return [];
  }

  const statement = db.prepare(
    `INSERT INTO topic_sources (topic_id, kind, title, url, snippet, author, license, fetched_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     RETURNING ${SOURCE_COLUMNS}`,
  );
  const update = db.prepare(
    `UPDATE topic_sources
        SET title = ?, url = ?, snippet = ?, author = ?, license = ?, fetched_at = ?
      WHERE id = ?
      RETURNING ${SOURCE_COLUMNS}`,
  );

  // The kind is the identity: a renamed article keeps its row, and the facts citing it survive.
  const known = new Map<string, number>(
    db
      .prepare("SELECT id, kind FROM topic_sources WHERE topic_id = ?")
      .all(topicId)
      .map((row): [string, number] => [asText(row.kind), asNumber(row.id)]),
  );

  const saved = sources.map((source) => {
    const id = known.get(source.kind);
    const row =
      id === undefined
        ? statement.get(
            topicId,
            source.kind,
            source.title,
            source.url,
            source.snippet,
            source.author,
            source.license,
            fetchedAt,
          )
        : update.get(
            source.title,
            source.url,
            source.snippet,
            source.author,
            source.license,
            fetchedAt,
            id,
          );

    return mapSource(requireRow(row, `Source was not saved: ${source.url}`));
  });

  removeMissing(topicId, "topic_sources", saved.map((source) => source.id));
  return saved;
}

/** Replaces the gallery of a topic and links every file to the Commons source it came from. */
export function saveTopicMedia(
  topicId: number,
  media: readonly TopicMediaInput[],
  sourceId: number | null,
): TopicMedia[] {
  return transaction(() => replaceTopicMedia(topicId, media, sourceId));
}

function replaceTopicMedia(
  topicId: number,
  media: readonly TopicMediaInput[],
  sourceId: number | null,
): TopicMedia[] {
  const db = getDb();

  if (media.length === 0) {
    db.prepare("DELETE FROM topic_media WHERE topic_id = ?").run(topicId);
    return [];
  }

  const statement = db.prepare(
    `INSERT INTO topic_media (topic_id, source_id, file_page_url, thumb_url, license, author, caption, position)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (topic_id, thumb_url) DO UPDATE SET
       source_id = excluded.source_id,
       file_page_url = excluded.file_page_url,
       license = excluded.license,
       author = excluded.author,
       caption = excluded.caption,
       position = excluded.position
     RETURNING ${MEDIA_COLUMNS}`,
  );

  const saved = media.map((file) =>
    mapMedia(
      requireRow(
        statement.get(
          topicId,
          sourceId,
          file.filePageUrl,
          file.thumbUrl,
          file.license,
          file.author,
          file.caption,
          file.position,
        ),
        `Media was not saved: ${file.filePageUrl}`,
      ),
    ),
  );

  removeMissing(topicId, "topic_media", saved.map((file) => file.id));
  return saved;
}

const FACT_COLUMNS = "id, topic_id, source_id, text, snippet, section, fact_type, difficulty_hint";

/** A stored fact: the candidate with the row it was given and the source it cites. */
export type Fact = FactCandidate & {
  id: number;
  topicId: number;
  sourceId: number;
};

/** Facts keep the order of the article. */
export function listFacts(topicId: number): Fact[] {
  return getDb()
    .prepare(`SELECT ${FACT_COLUMNS} FROM facts WHERE topic_id = ? ORDER BY id`)
    .all(topicId)
    .map(mapFact);
}

/**
 * Replaces the facts of a topic. A fact has no identity of its own — questions point at the
 * source, not at a fact — so a new extraction writes the whole set fresh.
 */
export function saveFacts(
  topicId: number,
  sourceId: number,
  facts: readonly FactCandidate[],
): Fact[] {
  return transaction(() => {
    const db = getDb();
    db.prepare("DELETE FROM facts WHERE topic_id = ?").run(topicId);

    if (facts.length === 0) return [];

    const statement = db.prepare(
      `INSERT INTO facts (topic_id, source_id, text, snippet, section, fact_type, difficulty_hint)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       RETURNING ${FACT_COLUMNS}`,
    );

    return facts.map((fact) =>
      mapFact(
        requireRow(
          statement.get(
            topicId,
            sourceId,
            fact.text,
            fact.snippet,
            fact.section,
            fact.factType,
            fact.difficultyHint,
          ),
          `Fact was not saved: ${fact.snippet}`,
        ),
      ),
    );
  });
}

/** A row that left the list leaves the table, so the page never shows a file the source dropped. */
function removeMissing(topicId: number, table: "topic_sources" | "topic_media", ids: number[]): void {
  const placeholders = ids.map(() => "?").join(", ");
  getDb()
    .prepare(`DELETE FROM ${table} WHERE topic_id = ? AND id NOT IN (${placeholders})`)
    .run(topicId, ...ids);
}

function requireRow(row: unknown, message: string): Record<string, unknown> {
  if (!row) throw new Error(message);
  return row as Record<string, unknown>;
}

function mapSource(row: Record<string, unknown>): TopicSource {
  const kind = asText(row.kind);
  if (kind !== TOPIC_SOURCE_KINDS.article && kind !== TOPIC_SOURCE_KINDS.commons) {
    throw new TypeError(`Unknown source kind: ${kind}`);
  }

  return {
    id: asNumber(row.id),
    topicId: asNumber(row.topic_id),
    kind,
    title: asText(row.title),
    url: asText(row.url),
    snippet: asNullableText(row.snippet),
    author: asNullableText(row.author),
    license: asNullableText(row.license),
    fetchedAt: asText(row.fetched_at),
  };
}

function mapMedia(row: Record<string, unknown>): TopicMedia {
  return {
    id: asNumber(row.id),
    sourceId: asNullableNumber(row.source_id),
    position: asNumber(row.position),
    filePageUrl: asText(row.file_page_url),
    thumbUrl: asText(row.thumb_url),
    license: asNullableText(row.license),
    author: asNullableText(row.author),
    caption: asNullableText(row.caption),
  };
}

function mapFact(row: Record<string, unknown>): Fact {
  const section = asText(row.section);
  if (section !== FACT_SECTIONS.lead && section !== FACT_SECTIONS.body) {
    throw new TypeError(`Unknown fact section: ${section}`);
  }

  return {
    id: asNumber(row.id),
    topicId: asNumber(row.topic_id),
    sourceId: asNumber(row.source_id),
    text: asText(row.text),
    snippet: asText(row.snippet),
    section,
    factType: asFactType(row.fact_type),
    difficultyHint: asNullableNumber(row.difficulty_hint),
  };
}

function asFactType(value: unknown): FactType {
  const type = asText(value);
  if (
    type !== FACT_TYPES.date &&
    type !== FACT_TYPES.number &&
    type !== FACT_TYPES.entity &&
    type !== FACT_TYPES.statement
  ) {
    throw new TypeError(`Unknown fact type: ${type}`);
  }
  return type;
}

function mapTopic(row: Record<string, unknown>): Topic {
  return {
    id: asNumber(row.id),
    title: asText(row.title),
    wikiTitle: asText(row.wiki_title),
    project: asText(row.project),
    viewsDay: asNumber(row.views_day),
    views7d: asNumber(row.views_7d),
    trendPct: asNumber(row.trend_pct),
    hasBaseline: asNumber(row.has_baseline) === 1,
    rank: asNullableNumber(row.rank),
    daily: asDaily(row.daily_json),
    summary: asNullableText(row.summary),
    leadImageUrl: asNullableText(row.lead_image_url),
    leadMedia: asLeadMedia(row.lead_media_json),
    fetchedAt: asText(row.fetched_at),
  };
}

function asText(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "bigint") return String(value);
  throw new TypeError(`Expected a text column, received ${typeof value}`);
}

function asNullableText(value: unknown): string | null {
  return value === null || value === undefined ? null : asText(value);
}

function asNumber(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  throw new TypeError(`Expected a numeric column, received ${typeof value}`);
}

function asNullableNumber(value: unknown): number | null {
  return value === null || value === undefined ? null : asNumber(value);
}

function asDaily(value: unknown): DailyViews[] {
  const parsed: unknown = JSON.parse(asText(value));
  if (!Array.isArray(parsed)) {
    throw new TypeError("daily_json must hold a JSON array");
  }
  return parsed.map((day) => {
    if (typeof day !== "object" || day === null) {
      throw new TypeError("daily_json entries must be objects");
    }
    const entry = day as Record<string, unknown>;
    return { date: asText(entry.date), views: asNumber(entry.views) };
  });
}

function asLeadMedia(value: unknown): TopicMediaItem | null {
  const parsed: unknown = JSON.parse(asText(value));
  if (parsed === null) return null;
  if (typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new TypeError("lead_media_json must hold a JSON object or null");
  }

  const item = parsed as Record<string, unknown>;
  if (typeof item.isLead !== "boolean") {
    throw new TypeError("lead_media_json.isLead must be a boolean");
  }

  return {
    fileTitle: asText(item.fileTitle),
    filePageUrl: asText(item.filePageUrl),
    thumbUrl: asText(item.thumbUrl),
    mime: asText(item.mime),
    width: asNumber(item.width),
    license: asNullableText(item.license),
    licenseUrl: asNullableText(item.licenseUrl),
    author: asNullableText(item.author),
    caption: asNullableText(item.caption),
    isLead: item.isLead,
  };
}

