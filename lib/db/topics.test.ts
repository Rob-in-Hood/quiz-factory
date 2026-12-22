import { describe, expect, it } from "vitest";
import { LEAD_MEDIA, topic, useTestDatabase } from "./test-support";
import { getTopic, listTopics, saveFeed } from "./topics";

useTestDatabase();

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

describe("getTopic", () => {
  it("reads one topic by its id", () => {
    const [saved] = saveFeed("ru.wikipedia", [topic("Тема")]);

    expect(getTopic(saved.id)).toMatchObject({ id: saved.id, title: "Тема", views7d: 5000 });
  });

  it("returns nothing for an unknown id", () => {
    expect(getTopic(999)).toBeUndefined();
  });
});
