import type { DailyViews, TopicMediaItem } from "../types";
import { getDb } from "./client";
import { asNullableNumber, asNullableText, asNumber, asText, transaction } from "./sql";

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
