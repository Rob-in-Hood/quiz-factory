import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FactCandidate, TopicMediaItem } from "../types";
import { closeDb, getDb, openDatabase, useDatabase } from "./client";
import {
  listFacts,
  listTopicMedia,
  listTopicSources,
  listTopics,
  saveFacts,
  saveFeed,
  saveTopicMedia,
  saveTopicSources,
  transaction,
  type TopicInput,
  type TopicMediaInput,
  type TopicSourceInput,
} from "./repo";

function topic(title: string, overrides: Partial<TopicInput> = {}): TopicInput {
  return {
    title,
    wikiTitle: title,
    project: "ru.wikipedia",
    viewsDay: 1000,
    views7d: 5000,
    trendPct: 0.1,
    hasBaseline: true,
    rank: 5,
    daily: [{ date: "2026-12-09", views: 100 }],
    summary: "Кратко о теме",
    leadImageUrl: null,
    leadMedia: null,
    fetchedAt: "2026-12-09T00:00:00.000Z",
    ...overrides,
  };
}

const LEAD_MEDIA: TopicMediaItem = {
  fileTitle: "File:Тема.jpg",
  filePageUrl: "https://commons.wikimedia.org/wiki/File:%D0%A2%D0%B5%D0%BC%D0%B0.jpg",
  thumbUrl: "https://upload.wikimedia.org/wikipedia/commons/thumb/1/1a/%D0%A2%D0%B5%D0%BC%D0%B0.jpg/800px.jpg",
  mime: "image/jpeg",
  width: 1200,
  license: "CC BY-SA 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
  author: "Иван Иванов",
  caption: null,
  isLead: true,
};

beforeEach(() => {
  useDatabase(openDatabase(":memory:"));
});

afterEach(() => {
  closeDb();
});

describe("saveFeed", () => {
  it("stores a snapshot and reads it back with its series", () => {
    saveFeed("ru.wikipedia", [topic("Тема")]);

    const [stored] = listTopics();
    expect(stored).toMatchObject({
      title: "Тема",
      project: "ru.wikipedia",
      views7d: 5000,
      hasBaseline: true,
      daily: [{ date: "2026-12-09", views: 100 }],
      leadMedia: null,
    });
  });

  it("stores the lead media with its licence, author and file page", () => {
    saveFeed("ru.wikipedia", [topic("Тема", { leadMedia: LEAD_MEDIA })]);

    const [stored] = listTopics();
    expect(stored.leadMedia).toEqual(LEAD_MEDIA);
  });

  it("clears the feed when the day gives no topic", () => {
    saveFeed("ru.wikipedia", [topic("Тема")]);

    saveFeed("ru.wikipedia", []);

    expect(listTopics()).toEqual([]);
  });

  it("drops a topic that left the ranking", () => {
    saveFeed("ru.wikipedia", [topic("Первая"), topic("Вторая")]);

    saveFeed("ru.wikipedia", [topic("Вторая")]);

    expect(listTopics().map((entry) => entry.title)).toEqual(["Вторая"]);
  });

  it("leaves another project untouched", () => {
    saveFeed("ru.wikipedia", [topic("Тема")]);

    saveFeed("en.wikipedia", []);

    expect(listTopics().map((entry) => entry.title)).toEqual(["Тема"]);
  });

  it("keeps one row per page when the same topic is saved again", () => {
    const [first] = saveFeed("ru.wikipedia", [topic("Тема")]);

    const [second] = saveFeed("ru.wikipedia", [topic("Тема", { views7d: 7000 })]);

    expect(second.id).toBe(first.id);
    expect(listTopics()).toHaveLength(1);
    expect(listTopics()[0].views7d).toBe(7000);
  });
});

describe("listTopics", () => {
  it("returns the cards in the daily ranking order", () => {
    saveFeed("ru.wikipedia", [
      topic("Третья", { rank: 30 }),
      topic("Первая", { rank: 3 }),
      topic("Вторая", { rank: 12 }),
    ]);

    expect(listTopics().map((entry) => entry.title)).toEqual(["Первая", "Вторая", "Третья"]);
  });

  it("puts a topic without a place after the ranked ones", () => {
    saveFeed("ru.wikipedia", [
      topic("Без места", { rank: null }),
      topic("В рейтинге", { rank: 50 }),
    ]);

    expect(listTopics().map((entry) => entry.title)).toEqual(["В рейтинге", "Без места"]);
  });

  it("orders two topics at the same place by the week's views", () => {
    saveFeed("ru.wikipedia", [
      topic("Ниже", { rank: 7, views7d: 4000 }),
      topic("Выше", { rank: 7, views7d: 6000 }),
    ]);

    expect(listTopics().map((entry) => entry.title)).toEqual(["Выше", "Ниже"]);
  });
});

describe("transaction", () => {
  it("rolls a nested snapshot back with the caller's transaction", () => {
    saveFeed("ru.wikipedia", [topic("Тема")]);

    expect(() =>
      transaction(() => {
        saveFeed("ru.wikipedia", [topic("Другая")]);
        throw new Error("boom");
      }),
    ).toThrow("boom");

    expect(listTopics().map((entry) => entry.title)).toEqual(["Тема"]);
  });
});

const FETCHED_AT = "2026-12-12T00:00:00.000Z";

const ARTICLE_SOURCE: TopicSourceInput = {
  kind: "article",
  title: "Тема",
  url: "https://ru.wikipedia.org/wiki/Тема",
  snippet: "Кратко о теме",
  author: null,
  license: null,
};

const COMMONS_SOURCE: TopicSourceInput = {
  kind: "commons",
  title: "Викисклад",
  url: "https://commons.wikimedia.org",
  snippet: null,
  author: null,
  license: null,
};

const GALLERY_FILE: TopicMediaInput = {
  position: 0,
  filePageUrl: "https://commons.wikimedia.org/wiki/File:Тема.jpg",
  thumbUrl: "https://upload.wikimedia.org/wikipedia/commons/thumb/Тема.jpg/800px.jpg",
  license: "CC BY-SA 4.0",
  author: "Иван Иванов",
  caption: "Портрет",
};

/** A fact tied to a source, so a rename can be checked against the rows that cite it. */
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

const FACT: FactCandidate = {
  text: "Родился 28 января 1963 года в селе Абрамцево Московской области.",
  snippet: "Родился 28 января 1963 года в селе Абрамцево Московской области.",
  section: "lead",
  factType: "date",
  difficultyHint: null,
};

/** A topic with its article source: facts cite the source they were read from. */
function topicWithArticle(): { topicId: number; sourceId: number } {
  const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);
  const [article] = saveTopicSources(stored.id, [ARTICLE_SOURCE], FETCHED_AT);
  return { topicId: stored.id, sourceId: article.id };
}

describe("facts", () => {
  it("stores the facts in article order with their section, type and hint", () => {
    const { topicId, sourceId } = topicWithArticle();
    const second: FactCandidate = {
      ...FACT,
      snippet: "В 1984—1986 годах работал администратором в отделе пропаганды.",
      text: "В 1984—1986 годах работал администратором в отделе пропаганды.",
      section: "body",
      factType: "number",
      difficultyHint: 2,
    };

    saveFacts(topicId, sourceId, [FACT, second]);

    expect(listFacts(topicId)).toMatchObject([
      {
        sourceId,
        text: FACT.text,
        snippet: FACT.snippet,
        section: "lead",
        factType: "date",
        difficultyHint: null,
      },
      {
        sourceId,
        snippet: second.snippet,
        section: "body",
        factType: "number",
        difficultyHint: 2,
      },
    ]);
  });

  it("replaces the facts of a topic and leaves another topic's facts alone", () => {
    const [first, other] = saveFeed("ru.wikipedia", [topic("Тема"), topic("Другая")]);
    const [firstArticle] = saveTopicSources(first.id, [ARTICLE_SOURCE], FETCHED_AT);
    const [otherArticle] = saveTopicSources(
      other.id,
      [
        {
          ...ARTICLE_SOURCE,
          title: "Другая",
          url: "https://ru.wikipedia.org/wiki/Другая",
        },
      ],
      FETCHED_AT,
    );
    saveFacts(first.id, firstArticle.id, [FACT]);
    saveFacts(other.id, otherArticle.id, [FACT]);

    saveFacts(first.id, firstArticle.id, [{ ...FACT, text: "Новая цитата", snippet: "Новая цитата" }]);

    expect(listFacts(first.id).map((fact) => fact.snippet)).toEqual(["Новая цитата"]);
    expect(listFacts(other.id).map((fact) => fact.snippet)).toEqual([FACT.snippet]);
  });

  it("clears the facts when an extraction gives none", () => {
    const { topicId, sourceId } = topicWithArticle();
    saveFacts(topicId, sourceId, [FACT]);

    saveFacts(topicId, sourceId, []);

    expect(listFacts(topicId)).toEqual([]);
  });

  it("removes the facts with their topic", () => {
    const { topicId, sourceId } = topicWithArticle();
    saveFacts(topicId, sourceId, [FACT]);

    saveFeed("ru.wikipedia", []);

    expect(listFacts(topicId)).toEqual([]);
  });
});
