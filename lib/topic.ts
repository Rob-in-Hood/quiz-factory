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

/** What the topic page shows: the stored card, the sources behind it and the gallery. */
export type TopicView = {
  topic: Topic;
  sources: TopicSource[];
  media: TopicMedia[];
  /** When the materials were read from the wiki; `null` when the topic was never opened. */
  materialsAt: string | null;
};

/** Commons is one source for every file of the gallery: the files themselves live on the file pages. */
const COMMONS_SOURCE = {
  kind: TOPIC_SOURCE_KINDS.commons,
  title: "Викисклад",
  url: "https://commons.wikimedia.org",
} as const;

/** A burst of first visits to one topic shares its refresh: the disk cache only helps afterwards. */
const refreshing = new Map<number, Promise<void>>();

/**
 * Reads the topic and its materials. The wiki is asked only when the stored materials are
 * missing or old; a failed refresh keeps what the database already holds.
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

/** The extract names the lead file the gallery must show first, so it is read before the files. */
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
      // The lead is the quote a question cites, so it comes from the extract rather than the feed.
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

/** A timestamp from the future would keep the page fresh for as long as the clock is wrong, so it counts as old. */
function isFresh(materialsAt: string | null, now: number): boolean {
  if (materialsAt === null) return false;

  const stored = Date.parse(materialsAt);
  const age = now - stored;
  return Number.isFinite(stored) && age >= 0 && age <= TOPIC_PAGE.materialsTtlMs;
}
