import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { TopicMediaItem } from "../types";
import { closeDb, openDatabase, useDatabase } from "./client";
import { listTopics, saveFeed, transaction, type TopicInput } from "./repo";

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

