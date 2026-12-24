import { TOPIC_SOURCE_KINDS, type TopicSourceKind } from "../consts";
import { getDb } from "./client";
import {
  asNullableNumber,
  asNullableText,
  asNumber,
  asText,
  requireRow,
  transaction,
} from "./sql";

/** Место, на которое может указывать факт или вопрос: сама статья или страница файла на Викискладе. */
export type TopicSourceInput = {
  kind: TopicSourceKind;
  title: string;
  url: string;
  /** Короткая цитата, которую экран показывает рядом со ссылкой. */
  snippet: string | null;
  author: string | null;
  license: string | null;
};

export type TopicSource = TopicSourceInput & {
  id: number;
  topicId: number;
  fetchedAt: string;
};

/** Файл галереи: лицензия, автор и страница файла — всё, что нужно подписи об авторстве. */
export type TopicMediaInput = {
  /** Место в галерее: хранится вместе с файлом, поэтому новый главный файл встаёт в начало. */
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

/** Сначала статья, потом Викисклад: статья — источник фактов, файлы её поддерживают. */
export function listTopicSources(topicId: number): TopicSource[] {
  return getDb()
    .prepare(
      `SELECT ${SOURCE_COLUMNS} FROM topic_sources WHERE topic_id = ?
       ORDER BY kind = 'commons', id`,
    )
    .all(topicId)
    .map(mapSource);
}

/** Галерея хранит место, которое отбор дал каждому файлу: новый главный файл занимает первое место. */
export function listTopicMedia(topicId: number): TopicMedia[] {
  return getDb()
    .prepare(`SELECT ${MEDIA_COLUMNS} FROM topic_media WHERE topic_id = ? ORDER BY position, id`)
    .all(topicId)
    .map(mapMedia);
}

/** Заменяет источники темы; источник того же вида сохраняет свой id, поэтому вопрос продолжает на него указывать. */
export function saveTopicSources(
  topicId: number,
  sources: readonly TopicSourceInput[],
  fetchedAt: string,
): TopicSource[] {
  // Одна транзакция, чтобы читатель никогда не увидел наполовину заменённый список.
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

  // Вид — это и есть личность: переименованная статья сохраняет свою строку, и факты, ссылающиеся на неё, остаются.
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

/** Заменяет галерею темы и привязывает каждый файл к источнику на Викискладе, откуда он пришёл. */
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

/** Строка, ушедшая из списка, уходит из таблицы, поэтому страница никогда не покажет файл, который источник убрал. */
function removeMissing(topicId: number, table: "topic_sources" | "topic_media", ids: number[]): void {
  const placeholders = ids.map(() => "?").join(", ");
  getDb()
    .prepare(`DELETE FROM ${table} WHERE topic_id = ? AND id NOT IN (${placeholders})`)
    .run(topicId, ...ids);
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
