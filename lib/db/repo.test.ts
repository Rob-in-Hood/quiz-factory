import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDb, openDatabase, useDatabase } from "./client";
import { listTopics, saveFeed, type TopicInput } from "./repo";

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
    popularity: 0.5,
    breakdown: { views: 0.3, trend: 0.1, rank: 0.1 },
    daily: [{ date: "2026-12-09", views: 100 }],
    summary: "Кратко о теме",
    leadImageUrl: null,
    fetchedAt: "2026-12-09T00:00:00.000Z",
    ...overrides,
  };
}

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
      breakdown: { views: 0.3, trend: 0.1, rank: 0.1 },
      daily: [{ date: "2026-12-09", views: 100 }],
    });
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

    const [second] = saveFeed("ru.wikipedia", [topic("Тема", { popularity: 0.9 })]);

    expect(second.id).toBe(first.id);
    expect(listTopics()).toHaveLength(1);
    expect(listTopics()[0].popularity).toBe(0.9);
  });
});
