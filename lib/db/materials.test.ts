import { describe, expect, it } from "vitest";
import { getDb } from "./client";
import { listTopicMedia, listTopicSources, saveTopicMedia, saveTopicSources } from "./materials";
import {
  ARTICLE_SOURCE,
  COMMONS_SOURCE,
  FETCHED_AT,
  GALLERY_FILE,
  topic,
  useTestDatabase,
} from "./test-support";
import { saveFeed } from "./topics";

useTestDatabase();

/** Факт, привязанный к источнику, чтобы переименование можно было проверить по строкам, которые на него ссылаются. */
function insertFact(topicId: number, sourceId: number): void {
  getDb()
    .prepare(
      `INSERT INTO facts (topic_id, source_id, text, snippet, section, fact_type)
       VALUES (?, ?, 'Факт', 'Факт', 'lead', 'statement')`,
    )
    .run(topicId, sourceId);
}

function countFacts(): number {
  return Number(getDb().prepare("SELECT COUNT(*) AS count FROM facts").get()?.count ?? 0);
}

describe("topic materials", () => {
  it("stores the sources with their quote and prints the article first", () => {
    const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);

    saveTopicSources(stored.id, [COMMONS_SOURCE, ARTICLE_SOURCE], FETCHED_AT);

    expect(listTopicSources(stored.id)).toMatchObject([
      { kind: "article", title: "Тема", snippet: "Кратко о теме", fetchedAt: FETCHED_AT },
      { kind: "commons", title: "Викисклад", snippet: null },
    ]);
  });

  it("keeps the id of a source that stays and drops the one that left", () => {
    const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);
    const [article] = saveTopicSources(stored.id, [ARTICLE_SOURCE, COMMONS_SOURCE], FETCHED_AT);

    saveTopicSources(stored.id, [{ ...ARTICLE_SOURCE, snippet: "Новая цитата" }], FETCHED_AT);

    const sources = listTopicSources(stored.id);
    expect(sources).toHaveLength(1);
    expect(sources[0]).toMatchObject({ id: article.id, snippet: "Новая цитата" });
  });

  it("keeps the article and its facts when the wiki renames the page", () => {
    const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);
    const [article] = saveTopicSources(stored.id, [ARTICLE_SOURCE, COMMONS_SOURCE], FETCHED_AT);
    insertFact(stored.id, article.id);

    saveTopicSources(
      stored.id,
      [
        { ...ARTICLE_SOURCE, title: "Новое имя", url: "https://ru.wikipedia.org/wiki/Новое_имя" },
        COMMONS_SOURCE,
      ],
      FETCHED_AT,
    );

    expect(listTopicSources(stored.id)[0]).toMatchObject({
      id: article.id,
      title: "Новое имя",
      url: "https://ru.wikipedia.org/wiki/Новое_имя",
    });
    expect(countFacts()).toBe(1);
  });

  it("moves a file to the place the ranking gives it", () => {
    const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);
    const other = {
      ...GALLERY_FILE,
      thumbUrl: "https://upload.wikimedia.org/wikipedia/commons/thumb/Другая.jpg/800px.jpg",
    };
    const [first, second] = saveTopicMedia(
      stored.id,
      [
        { ...GALLERY_FILE, position: 0 },
        { ...other, position: 1 },
      ],
      null,
    );

    saveTopicMedia(
      stored.id,
      [
        { ...other, position: 0 },
        { ...GALLERY_FILE, position: 1 },
      ],
      null,
    );

    expect(listTopicMedia(stored.id).map((file) => file.id)).toEqual([second.id, first.id]);
    expect(listTopicMedia(stored.id).map((file) => file.position)).toEqual([0, 1]);
  });

  it("stores the gallery with its credit and links every file to Commons", () => {
    const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);
    const sources = saveTopicSources(stored.id, [ARTICLE_SOURCE, COMMONS_SOURCE], FETCHED_AT);

    saveTopicMedia(stored.id, [GALLERY_FILE], sources[1].id);

    expect(listTopicMedia(stored.id)).toMatchObject([
      {
        sourceId: sources[1].id,
        license: "CC BY-SA 4.0",
        author: "Иван Иванов",
        caption: "Портрет",
      },
    ]);
  });

  it("keeps one row per file when the same gallery is saved again", () => {
    const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);
    const [first] = saveTopicMedia(stored.id, [GALLERY_FILE], null);

    const [second] = saveTopicMedia(stored.id, [{ ...GALLERY_FILE, license: "Public domain" }], null);

    expect(second.id).toBe(first.id);
    expect(listTopicMedia(stored.id)).toHaveLength(1);
    expect(listTopicMedia(stored.id)[0].license).toBe("Public domain");
  });

  it("removes the materials with their topic", () => {
    const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);
    saveTopicSources(stored.id, [ARTICLE_SOURCE], FETCHED_AT);
    saveTopicMedia(stored.id, [GALLERY_FILE], null);

    saveFeed("ru.wikipedia", []);

    expect(listTopicSources(stored.id)).toEqual([]);
    expect(listTopicMedia(stored.id)).toEqual([]);
  });
});
