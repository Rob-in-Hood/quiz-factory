import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TOPIC_PAGE } from "./consts";
import { closeDb, openDatabase, useDatabase } from "./db/client";
import { listTopicMedia, listTopicSources, saveFeed, type TopicInput } from "./db/repo";
import { loadTopicPage } from "./topic";
import type { TopicExtract, TopicMediaItem } from "./types";

const wiki = vi.hoisted(() => ({
  fetchTopicExtract: vi.fn(),
  fetchTopicMedia: vi.fn(),
}));

vi.mock("./sources/wikimedia", () => ({
  fetchTopicExtract: wiki.fetchTopicExtract,
  fetchTopicMedia: wiki.fetchTopicMedia,
}));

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

const EXTRACT: TopicExtract = {
  title: "Тема",
  namespaceId: 0,
  description: null,
  extract: "Лид статьи.",
  url: "https://ru.wikipedia.org/wiki/Тема",
  leadImageUrl: null,
  leadImageName: "Тема.jpg",
};

const MEDIA: TopicMediaItem[] = [
  {
    fileTitle: "File:Тема.jpg",
    filePageUrl: "https://commons.wikimedia.org/wiki/File:Тема.jpg",
    thumbUrl: "https://upload.wikimedia.org/800px-Тема.jpg",
    mime: "image/jpeg",
    width: 1200,
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
    author: "Иван Иванов",
    caption: "Портрет",
    isLead: true,
  },
];

beforeEach(() => {
  useDatabase(openDatabase(":memory:"));
  wiki.fetchTopicExtract.mockReset();
  wiki.fetchTopicMedia.mockReset();
});

afterEach(() => {
  closeDb();
});

describe("loadTopicPage", () => {
  it("stores the article, Commons and the gallery of a topic", async () => {
    wiki.fetchTopicExtract.mockResolvedValue(EXTRACT);
    wiki.fetchTopicMedia.mockResolvedValue(MEDIA);
    const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);

    const view = await loadTopicPage(stored.id);

    expect(view?.sources).toMatchObject([
      { kind: "article", title: "Тема", url: EXTRACT.url, snippet: "Лид статьи." },
      { kind: "commons", title: "Викисклад", url: "https://commons.wikimedia.org" },
    ]);
    expect(view?.media).toMatchObject([
      { thumbUrl: MEDIA[0].thumbUrl, license: "CC BY-SA 4.0", author: "Иван Иванов" },
    ]);
    // Галерея ссылается на строку Викисклада, поэтому вопрос может добраться до своего источника через неё.
    expect(view?.media[0].sourceId).toBe(view?.sources[1].id);
    expect(listTopicSources(stored.id)).toHaveLength(2);
    expect(listTopicMedia(stored.id)).toHaveLength(1);
  });

  it("shows the lead file the extract names first", async () => {
    wiki.fetchTopicExtract.mockResolvedValue(EXTRACT);
    wiki.fetchTopicMedia.mockResolvedValue(MEDIA);
    const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);

    await loadTopicPage(stored.id);

    expect(wiki.fetchTopicMedia).toHaveBeenCalledWith({
      title: "Тема",
      project: "ru.wikipedia",
      leadImageName: "Тема.jpg",
    });
  });

  it("asks the wiki once a day", async () => {
    wiki.fetchTopicExtract.mockResolvedValue(EXTRACT);
    wiki.fetchTopicMedia.mockResolvedValue(MEDIA);
    const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);
    const now = Date.now();

    await loadTopicPage(stored.id, now);
    await loadTopicPage(stored.id, now + TOPIC_PAGE.materialsTtlMs - 1_000);
    expect(wiki.fetchTopicExtract).toHaveBeenCalledTimes(1);

    await loadTopicPage(stored.id, now + TOPIC_PAGE.materialsTtlMs + 1_000);
    expect(wiki.fetchTopicExtract).toHaveBeenCalledTimes(2);
  });

  it("reads the wiki again when the stored time is in the future", async () => {
    wiki.fetchTopicExtract.mockResolvedValue(EXTRACT);
    wiki.fetchTopicMedia.mockResolvedValue(MEDIA);
    const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);

    // Материал сохранён сейчас, а эти часы далеко позади него, поэтому защита не должна верить метке.
    await loadTopicPage(stored.id, 1_000);
    await loadTopicPage(stored.id, 2_000);

    expect(wiki.fetchTopicExtract).toHaveBeenCalledTimes(2);
  });

  it("shares one refresh between two first visits", async () => {
    wiki.fetchTopicExtract.mockResolvedValue(EXTRACT);
    wiki.fetchTopicMedia.mockResolvedValue(MEDIA);
    const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);

    await Promise.all([loadTopicPage(stored.id), loadTopicPage(stored.id)]);

    expect(wiki.fetchTopicExtract).toHaveBeenCalledTimes(1);
    expect(wiki.fetchTopicMedia).toHaveBeenCalledTimes(1);
  });

  it("keeps the stored time when the wiki fails", async () => {
    wiki.fetchTopicExtract.mockResolvedValueOnce(EXTRACT);
    wiki.fetchTopicMedia.mockResolvedValueOnce(MEDIA);
    const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);
    const now = Date.now();
    await loadTopicPage(stored.id, now);
    const storedAt = listTopicSources(stored.id)[0].fetchedAt;

    wiki.fetchTopicExtract.mockRejectedValueOnce(new Error("no network"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    await loadTopicPage(stored.id, now + TOPIC_PAGE.materialsTtlMs + 1_000);
    warn.mockRestore();

    expect(listTopicSources(stored.id)[0].fetchedAt).toBe(storedAt);
  });

  it("keeps the stored materials when the wiki fails", async () => {
    wiki.fetchTopicExtract.mockResolvedValueOnce(EXTRACT);
    wiki.fetchTopicMedia.mockResolvedValueOnce(MEDIA);
    const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);
    const now = Date.now();
    await loadTopicPage(stored.id, now);

    wiki.fetchTopicExtract.mockRejectedValueOnce(new Error("no network"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    const view = await loadTopicPage(stored.id, now + TOPIC_PAGE.materialsTtlMs + 1_000);
    warn.mockRestore();

    expect(view?.sources).toHaveLength(2);
    expect(view?.media).toHaveLength(1);
  });

  it("throws on the first load when the wiki fails and nothing is stored", async () => {
    wiki.fetchTopicExtract.mockRejectedValueOnce(new Error("no network"));
    const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);

    await expect(loadTopicPage(stored.id)).rejects.toThrow("no network");
  });

  it("keeps the article alone when no file is usable", async () => {
    wiki.fetchTopicExtract.mockResolvedValue(EXTRACT);
    wiki.fetchTopicMedia.mockResolvedValue([]);
    const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);

    const view = await loadTopicPage(stored.id);

    expect(view?.sources.map((source) => source.kind)).toEqual(["article"]);
    expect(view?.media).toEqual([]);
  });

  it("returns nothing for an unknown topic", async () => {
    expect(await loadTopicPage(9_999)).toBeNull();
    expect(wiki.fetchTopicExtract).not.toHaveBeenCalled();
  });
});
