import { getDb } from "./client";

export type Breakdown = Record<string, number>;

export type TopicInput = {
  title: string;
  wikiTitle: string;
  project: string;
  viewsDay: number;
  views7d: number;
  trendPct: number;
  rank: number | null;
  popularity: number;
  breakdown: Breakdown;
  summary: string | null;
  leadImageUrl: string | null;
  fetchedAt: string;
};

export type Topic = TopicInput & { id: number };

const TOPIC_COLUMNS = `id, title, wiki_title, project, views_day, views_7d, trend_pct, rank,
  popularity, breakdown_json, summary, lead_image_url, fetched_at`;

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

export function listTopics(): Topic[] {
  return getDb()
    .prepare(`SELECT ${TOPIC_COLUMNS} FROM topics ORDER BY popularity DESC, title ASC`)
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
         popularity, breakdown_json, summary, lead_image_url, fetched_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (project, wiki_title) DO UPDATE SET
         title = excluded.title,
         views_day = excluded.views_day,
         views_7d = excluded.views_7d,
         trend_pct = excluded.trend_pct,
         rank = excluded.rank,
         popularity = excluded.popularity,
         breakdown_json = excluded.breakdown_json,
         summary = excluded.summary,
         lead_image_url = excluded.lead_image_url,
         fetched_at = excluded.fetched_at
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
      input.popularity,
      JSON.stringify(input.breakdown),
      input.summary,
      input.leadImageUrl,
      input.fetchedAt,
    );

  if (!row) {
    throw new Error(`Topic was not saved: ${input.project}/${input.wikiTitle}`);
  }
  return mapTopic(row);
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
    rank: asNullableNumber(row.rank),
    popularity: asNumber(row.popularity),
    breakdown: asBreakdown(row.breakdown_json),
    summary: asNullableText(row.summary),
    leadImageUrl: asNullableText(row.lead_image_url),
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

function asBreakdown(value: unknown): Breakdown {
  const parsed: unknown = JSON.parse(asText(value));
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new TypeError("breakdown_json must hold a JSON object");
  }
  return Object.fromEntries(
    Object.entries(parsed).map(([term, weight]) => [term, asNumber(weight)]),
  );
}
