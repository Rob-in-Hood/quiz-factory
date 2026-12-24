import { TOPIC_PAGE, TOPIC_SOURCE_KINDS } from "./consts";
import {
  getTopic,
  listTopicMedia,
  listTopicSources,
  saveTopicMedia,
  saveTopicSources,
  transaction,
  type Topic,
  type TopicMedia,
  type TopicSource,
  type TopicSourceInput,
} from "./db/repo";
import { fetchTopicExtract, fetchTopicMedia } from "./sources/wikimedia";

/** Что показывает страница темы: сохранённую карточку, источники за ней и галерею. */
export type TopicView = {
  topic: Topic;
  sources: TopicSource[];
  media: TopicMedia[];
  /** Когда материалы читались из вики; `null`, если тему ещё ни разу не открывали. */
  materialsAt: string | null;
};

/** Викисклад — один источник для всех файлов галереи: сами файлы живут на своих страницах. */
const COMMONS_SOURCE = {
  kind: TOPIC_SOURCE_KINDS.commons,
  title: "Викисклад",
  url: "https://commons.wikimedia.org",
} as const;

/** Пачка первых заходов на одну тему делит одно обновление: дисковый кэш помогает только потом. */
const refreshing = new Map<number, Promise<void>>();

/**
 * Читает тему и её материалы. Вики спрашивается, только когда сохранённые материалы
 * пропали или устарели; неудачное обновление оставляет то, что уже лежит в базе.
 */
export async function loadTopicPage(
  id: number,
  now: number = Date.now(),
): Promise<TopicView | null> {
  const topic = getTopic(id);
  if (!topic) return null;

  const stored = readMaterials(id);
  if (isFresh(stored.materialsAt, now)) return { topic, ...stored };

  try {
    await refreshOnce(topic);
  } catch (error) {
    if (stored.sources.length === 0) throw error;
    console.warn(`[topic] materials of ${topic.title} kept from the database`, error);
    return { topic, ...stored };
  }

  return { topic, ...readMaterials(id) };
}

function refreshOnce(topic: Topic): Promise<void> {
  const running = refreshing.get(topic.id);
  if (running) return running;

  const work = refreshMaterials(topic).finally(() => refreshing.delete(topic.id));
  refreshing.set(topic.id, work);
  return work;
}

/** Выдержка называет главный файл, который галерея должна показать первым, поэтому она читается раньше файлов. */
async function refreshMaterials(topic: Topic): Promise<void> {
  const extract = await fetchTopicExtract({ title: topic.wikiTitle, project: topic.project });
  const media = await fetchTopicMedia({
    title: extract.title,
    project: topic.project,
    leadImageName: extract.leadImageName,
  });

  const fetchedAt = new Date().toISOString();
  const sources: TopicSourceInput[] = [
    {
      kind: TOPIC_SOURCE_KINDS.article,
      title: extract.title,
      url: extract.url,
      // Лид — это цитата, на которую ссылается вопрос, поэтому он берётся из выдержки, а не из ленты.
      snippet: extract.extract.length > 0 ? extract.extract : topic.summary,
      author: null,
      license: null,
    },
  ];
  if (media.length > 0) {
    sources.push({ ...COMMONS_SOURCE, snippet: null, author: null, license: null });
  }

  transaction(() => {
    const saved = saveTopicSources(topic.id, sources, fetchedAt);
    const commons = saved.find((source) => source.kind === TOPIC_SOURCE_KINDS.commons);
    saveTopicMedia(
      topic.id,
      media.map((file, position) => ({
        position,
        filePageUrl: file.filePageUrl,
        thumbUrl: file.thumbUrl,
        license: file.license,
        author: file.author,
        caption: file.caption,
      })),
      commons?.id ?? null,
    );
  });

  console.info(`[topic] ${topic.title}: ${sources.length} sources, ${media.length} files`);
}

function readMaterials(topicId: number): Omit<TopicView, "topic"> {
  const sources = listTopicSources(topicId);
  const media = listTopicMedia(topicId);

  return {
    sources,
    media,
    materialsAt: sources.reduce<string | null>(
      (latest, source) => (latest === null || source.fetchedAt > latest ? source.fetchedAt : latest),
      null,
    ),
  };
}

/** Метка из будущего держала бы страницу свежей, пока часы идут неверно, поэтому она считается старой. */
function isFresh(materialsAt: string | null, now: number): boolean {
  if (materialsAt === null) return false;

  const stored = Date.parse(materialsAt);
  const age = now - stored;
  return Number.isFinite(stored) && age >= 0 && age <= TOPIC_PAGE.materialsTtlMs;
}
