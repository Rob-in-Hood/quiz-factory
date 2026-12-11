import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TOPIC_FEED, TOPIC_FIT } from "./consts";
import { closeDb, openDatabase, useDatabase } from "./db/client";
import { listTopics } from "./db/repo";
import {
  buildSnapshot,
  loadFeed,
  refreshFeed,
  selectCandidates,
  summarizeLead,
  type LoadedCandidate,
} from "./feed";
import type { PageviewsTop, TopicMediaItem } from "./types";

const sources = vi.hoisted(() => ({
  fetchTopPageviews: vi.fn(),
  fetchTopicExtract: vi.fn(),
  fetchTopicMedia: vi.fn(),
  fetchTopicTrend: vi.fn(),
}));

vi.mock("./sources/wikimedia", () => ({
  assertWikiProject: (project: string) => project,
  fetchTopPageviews: sources.fetchTopPageviews,
  fetchTopicExtract: sources.fetchTopicExtract,
  fetchTopicMedia: sources.fetchTopicMedia,
  fetchTopicTrend: sources.fetchTopicTrend,
}));

const LEAD = "Жизнь и работа описаны в статье подробно. ".repeat(10);

const MEDIA_ITEM: TopicMediaItem = {
  fileTitle: "File:Тема.jpg",
  filePageUrl: "https://commons.wikimedia.org/wiki/File:%D0%A2%D0%B5%D0%BC%D0%B0.jpg",
  thumbUrl: "https://upload.wikimedia.org/800px-%D0%A2%D0%B5%D0%BC%D0%B0.jpg",
  mime: "image/jpeg",
  width: 1200,
  license: "CC BY-SA 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
  author: "Иван Иванов",
  caption: null,
  isLead: true,
};

function candidate(title: string, overrides: Partial<LoadedCandidate> = {}): LoadedCandidate {
  return {
    title,
    namespaceId: 0,
    lead: LEAD,
    hasUsableMedia: true,
    viewsDay: 1000,
    rank: 5,
    views7d: 5000,
    trendPct: 0.1,
    hasBaseline: true,
    daily: [{ date: "2026-12-01", views: 10 }],
    summary: null,
    leadImageUrl: null,
    leadMedia: null,
    ...overrides,
  };
}

function ranking(titles: string[]): PageviewsTop {
  return {
    date: "2026-12-09",
    project: "ru.wikipedia",
    articles: titles.map((title, index) => ({ title, views: 10_000 - index, rank: index + 1 })),
  };
}

describe("selectCandidates", () => {
  it("drops service pages, lists and calendar pages without a request", () => {
    const top = ranking([
      "Заглавная_страница",
      "Список_умерших_в_2026_году",
      "8_декабря",
      "Фрейндлих,_Алиса_Бруновна",
      "Германика",
    ]);

    expect(selectCandidates(top).map((item) => item.title)).toEqual([
      "Фрейндлих,_Алиса_Бруновна",
      "Германика",
    ]);
  });

  it("keeps the ranking order and cuts at the limit", () => {
    const top = ranking(["Первая", "Вторая", "Третья"]);

    expect(selectCandidates(top, 2)).toEqual([
      { title: "Первая", viewsDay: 10_000, rank: 1 },
      { title: "Вторая", viewsDay: 9_999, rank: 2 },
    ]);
  });
});

describe("summarizeLead", () => {
  it("returns nothing for an empty lead", () => {
    expect(summarizeLead("   \n  ")).toBeNull();
  });

  it("keeps a lead that already fits", () => {
    expect(summarizeLead(" Короткий лид. ")).toBe("Короткий лид.");
  });

  it("cuts at a word boundary and marks the cut", () => {
    expect(summarizeLead("Слово ".repeat(100), 30)).toBe("Слово Слово Слово Слово Слово…");
  });

  it("collapses whitespace", () => {
    expect(summarizeLead("  Первый\n\nвторой   третий  ")).toBe("Первый второй третий");
  });

  it("drops a separator that ended up at the cut", () => {
    const text = `${"а".repeat(219)}, хвост`;

    expect(summarizeLead(text, 220)).toBe(`${"а".repeat(219)}…`);
    expect(summarizeLead(`${"б".repeat(TOPIC_FEED.summaryChars)} , конец`)).toBe(
      `${"б".repeat(TOPIC_FEED.summaryChars)}…`,
    );
  });
});

describe("buildSnapshot", () => {
  it("keeps the ranking order and says why a candidate was rejected", () => {
    const { topics, rejected } = buildSnapshot(
      [
        candidate("Хорошая тема"),
        candidate("Короткая", { lead: "мало" }),
        candidate("Без файлов", { hasUsableMedia: false }),
        candidate("Служебная:Поиск", { namespaceId: -1 }),
      ],
      { project: "ru.wikipedia", fetchedAt: "2026-12-09T00:00:00.000Z" },
    );

    expect(topics.map((topic) => topic.title)).toEqual(["Хорошая тема"]);
    expect(rejected).toEqual([
      { title: "Короткая", reason: "short_lead" },
      { title: "Без файлов", reason: "no_media" },
      { title: "Служебная:Поиск", reason: "service_page" },
    ]);
  });

  it("scores exactly the topics the feed shows", () => {
    const { topics } = buildSnapshot(
      [
        candidate("Первая", { views7d: 9000, trendPct: 0.5, rank: 1 }),
        candidate("Вторая", { views7d: 4000, trendPct: 0, rank: 50 }),
      ],
      { project: "ru.wikipedia", fetchedAt: "2026-12-09T00:00:00.000Z" },
    );

    expect(topics[0].popularity).toBeGreaterThan(topics[1].popularity);
    for (const topic of topics) {
      const { views, trend, rank } = topic.breakdown;
      expect(views + trend + rank).toBeCloseTo(topic.popularity, 4);
    }
  });

  it("carries the series, the baseline flag and the batch timestamp", () => {
    const daily = [
      { date: "2026-12-08", views: 10 },
      { date: "2026-12-09", views: 20 },
    ];
    const { topics } = buildSnapshot([candidate("Тема", { daily, hasBaseline: false })], {
      project: "ru.wikipedia",
      fetchedAt: "2026-12-09T00:00:00.000Z",
    });

    expect(topics[0]).toMatchObject({
      project: "ru.wikipedia",
      wikiTitle: "Тема",
      daily,
      hasBaseline: false,
      fetchedAt: "2026-12-09T00:00:00.000Z",
    });
  });

  it("keeps the file the card shows with its licence", () => {
    const { topics } = buildSnapshot([candidate("Тема", { leadMedia: MEDIA_ITEM })], {
      project: "ru.wikipedia",
      fetchedAt: "2026-12-09T00:00:00.000Z",
    });

    expect(topics[0].leadMedia).toEqual(MEDIA_ITEM);
  });

  it("counts a page reached by two ranking titles once", () => {
    const { topics } = buildSnapshot([candidate("Тема"), candidate("Тема", { rank: 7 })], {
      project: "ru.wikipedia",
      fetchedAt: "2026-12-09T00:00:00.000Z",
    });

    expect(topics).toHaveLength(1);
  });

  it("stores no more cards than the limit", () => {
    const { topics } = buildSnapshot(
      [candidate("Первая"), candidate("Вторая"), candidate("Третья")],
      { project: "ru.wikipedia", fetchedAt: "2026-12-09T00:00:00.000Z", limit: 2 },
    );

    expect(topics.map((topic) => topic.title)).toEqual(["Первая", "Вторая"]);
  });
});

describe("loadFeed", () => {
  const emptyDay: PageviewsTop = {
    date: "2026-12-09",
    project: "ru.wikipedia",
    articles: [
      { title: "Заглавная_страница", views: 900, rank: 1 },
      { title: "Список_умерших_в_2026_году", views: 800, rank: 2 },
    ],
  };

  beforeEach(() => {
    useDatabase(openDatabase(":memory:"));
    sources.fetchTopPageviews.mockReset();
    sources.fetchTopicExtract.mockReset();
    sources.fetchTopicMedia.mockReset();
    sources.fetchTopicTrend.mockReset();
    sources.fetchTopPageviews.mockResolvedValue(emptyDay);
  });

  afterEach(() => {
    closeDb();
  });

  it("does not ask for the same day again when it gave no topic", async () => {
    const now = Date.now();

    const first = await loadFeed(now);
    expect(first.topics).toEqual([]);

    const second = await loadFeed(now + 60 * 60 * 1000);

    expect(second.topics).toEqual([]);
    expect(sources.fetchTopPageviews).toHaveBeenCalledTimes(1);
  });

  it("rebuilds the feed once the snapshot is six hours old", async () => {
    const now = Date.now();

    await loadFeed(now);

    const later = await loadFeed(now + TOPIC_FEED.refreshAfterMs + 1000);

    expect(later.topics).toEqual([]);
    expect(sources.fetchTopPageviews).toHaveBeenCalledTimes(2);
  });

  it("surfaces a failed refresh instead of an empty feed", async () => {
    sources.fetchTopPageviews.mockRejectedValue(new Error("offline"));

    await expect(loadFeed(Date.now())).rejects.toThrow("offline");
    expect(listTopics()).toEqual([]);
  });

  it("keeps the stored cards when the refresh fails", async () => {
    sources.fetchTopPageviews.mockResolvedValue(ranking(["Тема"]));
    sources.fetchTopicExtract.mockResolvedValue({
      title: "Тема",
      namespaceId: 0,
      description: null,
      extract: LEAD,
      url: "https://ru.wikipedia.org/wiki/%D0%A2%D0%B5%D0%BC%D0%B0",
      leadImageUrl: null,
      leadImageName: null,
    });
    sources.fetchTopicMedia.mockResolvedValue([MEDIA_ITEM]);
    sources.fetchTopicTrend.mockResolvedValue({
      views7d: 5000,
      trendPct: 0.1,
      hasBaseline: true,
      recentMean: 100,
      previousWeekMean: 90,
      daily: [{ date: "2026-12-09", views: 100 }],
    });

    const first = await loadFeed(Date.now());
    expect(first.topics).toHaveLength(1);

    sources.fetchTopPageviews.mockRejectedValue(new Error("offline"));
    const later = await loadFeed(Date.now() + TOPIC_FEED.refreshAfterMs + 1000);

    expect(later.topics.map((topic) => topic.title)).toEqual(["Тема"]);
  });

  it("spends no media and trend request on a lead that is only padding", async () => {
    sources.fetchTopPageviews.mockResolvedValue({
      date: "2026-12-09",
      project: "ru.wikipedia",
      articles: [{ title: "Тема", views: 1000, rank: 3 }],
    });
    sources.fetchTopicExtract.mockResolvedValue({
      title: "Тема",
      namespaceId: 0,
      description: null,
      extract: `${" ".repeat(10)}${"а".repeat(TOPIC_FIT.minLeadChars - 5)}`,
      url: "https://ru.wikipedia.org/wiki/%D0%A2%D0%B5%D0%BC%D0%B0",
      leadImageUrl: null,
      leadImageName: null,
    });

    const feed = await loadFeed(Date.now());

    expect(feed.topics).toEqual([]);
    expect(sources.fetchTopicMedia).not.toHaveBeenCalled();
    expect(sources.fetchTopicTrend).not.toHaveBeenCalled();
  });
});

describe("refreshFeed", () => {
  beforeEach(() => {
    useDatabase(openDatabase(":memory:"));
    sources.fetchTopPageviews.mockReset();
    sources.fetchTopicExtract.mockReset();
    sources.fetchTopicMedia.mockReset();
    sources.fetchTopicTrend.mockReset();

    sources.fetchTopicMedia.mockResolvedValue([MEDIA_ITEM]);
    sources.fetchTopicTrend.mockResolvedValue({
      views7d: 1000,
      trendPct: 0.1,
      hasBaseline: true,
      recentMean: 100,
      previousWeekMean: 90,
      daily: [{ date: "2026-12-09", views: 100 }],
    });
  });

  afterEach(() => {
    closeDb();
  });

  it("gives a redirect and its target one card", async () => {
    sources.fetchTopPageviews.mockResolvedValue(ranking(["Тема", "Тема (редирект)", "Вторая"]));
    sources.fetchTopicExtract.mockImplementation(({ title }: { title: string }) =>
      Promise.resolve({
        title: title === "Тема (редирект)" ? "Тема" : title,
        namespaceId: 0,
        description: null,
        extract: LEAD,
        url: "https://ru.wikipedia.org/wiki/%D0%A2%D0%B5%D0%BC%D0%B0",
        leadImageUrl: null,
        leadImageName: null,
      }),
    );

    const result = await refreshFeed({ limit: 2 });

    expect(result.stored).toBe(2);
    expect(listTopics().map((topic) => topic.title).sort()).toEqual(["Вторая", "Тема"]);
    expect(sources.fetchTopicExtract).toHaveBeenCalledTimes(3);
    expect(sources.fetchTopicMedia).toHaveBeenCalledTimes(2);
    expect(sources.fetchTopicTrend).toHaveBeenCalledTimes(2);
  });

  it("stops at the limit instead of loading every candidate", async () => {
    sources.fetchTopPageviews.mockResolvedValue(ranking(["Первая", "Вторая", "Третья"]));
    sources.fetchTopicExtract.mockImplementation(({ title }: { title: string }) =>
      Promise.resolve({
        title,
        namespaceId: 0,
        description: null,
        extract: LEAD,
        url: "https://ru.wikipedia.org/wiki/%D0%A2%D0%B5%D0%BC%D0%B0",
        leadImageUrl: null,
        leadImageName: null,
      }),
    );

    const result = await refreshFeed({ limit: 1 });

    expect(result.stored).toBe(1);
    expect(sources.fetchTopicExtract).toHaveBeenCalledTimes(1);
  });
});

