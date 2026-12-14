import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toAppError } from "../errors";
import { closeDb, openDatabase, useDatabase } from "../db/client";
import { listTopics } from "../db/repo";
import { refreshFeed } from "../feed";
import { loadTopicPage } from "../topic";
import {
  dataMode,
  FixtureError,
  fixtureBody,
  fixturePath,
  fixtureToday,
  readFixtureSnapshot,
  resolveFixture,
  type FixtureSnapshot,
} from "./fixtures";
import { fetchTopicExtract, fetchTopPageviews } from "./wikimedia";

const ORIGINAL_MODE = process.env.DATA_MODE;

const EXTRACT_BODY = {
  query: { pages: [{ title: "Тема статья", ns: 0, extract: "Лид статьи." }] },
};
const IMAGE_BODY = {
  query: { pages: [{ title: "Тема статья", images: [{ title: "Файл:A.jpg", ns: 6 }] }] },
};
const SNAPSHOT: FixtureSnapshot = {
  version: 1,
  project: "ru.wikipedia",
  capturedOn: "2026-12-14",
  rankingDate: "2026-12-13",
  ranking: {
    items: [
      {
        year: "2026",
        month: "12",
        day: "13",
        articles: [{ article: "Тема_статья", views: 10, rank: 1 }],
      },
    ],
  },
  extracts: { "Тема_статья": EXTRACT_BODY },
  trends: {
    "Тема статья": { items: [{ timestamp: "2026121300", views: 5 }] },
  },
  images: { "Тема статья": IMAGE_BODY },
  imageinfo: {
    pages: [
      { title: "File:A.jpg", imageinfo: [{ mime: "image/jpeg" }] },
      { title: "File:B.jpg", imageinfo: [{ mime: "image/png" }] },
    ],
  },
};

function restoreMode(): void {
  if (ORIGINAL_MODE === undefined) delete process.env.DATA_MODE;
  else process.env.DATA_MODE = ORIGINAL_MODE;
}

afterEach(() => {
  restoreMode();
  vi.unstubAllGlobals();
});

describe("dataMode", () => {
  it("defaults to live and accepts fixtures", () => {
    delete process.env.DATA_MODE;
    expect(dataMode()).toBe("live");

    process.env.DATA_MODE = "fixtures";
    expect(dataMode()).toBe("fixtures");
  });

  it("rejects an unsupported mode before any request", () => {
    process.env.DATA_MODE = "offline";
    expect(() => dataMode()).toThrowError(FixtureError);
    expect(() => dataMode()).toThrow(/DATA_MODE/);
  });
});

describe("resolveFixture", () => {
  it("returns the captured ranking regardless of the requested day", () => {
    const url =
      "https://wikimedia.org/api/rest_v1/metrics/pageviews/top/ru.wikipedia/all-access/2026/12/13";

    expect(resolveFixture(SNAPSHOT, url)).toBe(SNAPSHOT.ranking);
    expect(
      resolveFixture(
        SNAPSHOT,
        "https://wikimedia.org/api/rest_v1/metrics/pageviews/top/en.wikipedia/all-access/2026/12/13",
      ),
    ).toBeUndefined();
  });

  it("finds extracts and images by ranking and canonical title", () => {
    const extract = (title: string) =>
      resolveFixture(
        SNAPSHOT,
        `https://ru.wikipedia.org/w/api.php?action=query&prop=extracts%7Cpageimages&titles=${encodeURIComponent(title)}`,
      );
    const images = (title: string) =>
      resolveFixture(
        SNAPSHOT,
        `https://ru.wikipedia.org/w/api.php?action=query&prop=images&titles=${encodeURIComponent(title)}`,
      );

    expect(extract("Тема_статья")).toBe(EXTRACT_BODY);
    expect(extract("Тема статья")).toBe(EXTRACT_BODY);
    expect(images("Тема_статья")).toBe(IMAGE_BODY);
  });

  it("finds a trend series by title", () => {
    const url =
      "https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/ru.wikipedia/all-access/all-agents/" +
      `${encodeURIComponent("Тема статья")}/daily/20261204/20261213`;

    expect(resolveFixture(SNAPSHOT, url)).toBe(SNAPSHOT.trends["Тема статья"]);
  });

  it("answers imageinfo with the requested pages only", () => {
    const url =
      "https://commons.wikimedia.org/w/api.php?action=query&prop=imageinfo&titles=" +
      encodeURIComponent("File:A.jpg|File:C.jpg");

    expect(resolveFixture(SNAPSHOT, url)).toEqual({
      query: { pages: [SNAPSHOT.imageinfo.pages[0]] },
    });
  });

  it("returns nothing for an unknown URL and rejects a malformed URL", () => {
    expect(resolveFixture(SNAPSHOT, "https://example.test/nope")).toBeUndefined();
    expect(() => resolveFixture(SNAPSHOT, "not a url")).toThrow(FixtureError);
  });
});

describe("snapshot files", () => {
  it("reports a missing snapshot as a fixture error", () => {
    expect(fixturePath("ru.wikipedia", "/repo")).toBe("/repo/data/fixtures/ru.wikipedia.json");
    expect(() => readFixtureSnapshot("nope.wikipedia", "/tmp/qf-missing-root")).toThrowError(
      FixtureError,
    );
  });

  it("reads the committed snapshot and its capture day", () => {
    const snapshot = readFixtureSnapshot("ru.wikipedia");

    expect(snapshot.project).toBe("ru.wikipedia");
    expect(fixtureToday("ru.wikipedia")).toBe(snapshot.capturedOn);
    expect(Object.keys(snapshot.trends).length).toBeGreaterThanOrEqual(10);
  });

  it("turns an unknown URL into a missing fixture error", () => {
    expect(() =>
      fixtureBody("https://commons.wikimedia.org/w/api.php?action=query&titles=Nope"),
    ).toThrow(FixtureError);
  });

  it("rejects a malformed URL before reading the snapshot", () => {
    expect(() => fixtureBody("not a url")).toThrow(FixtureError);
  });
});

describe("offline feed from fixtures", () => {
  beforeEach(() => {
    process.env.DATA_MODE = "fixtures";
    useDatabase(openDatabase(":memory:"));
  });

  afterEach(() => {
    closeDb();
  });

  it("builds the feed and topic materials without the network", async () => {
    const fetchSpy = vi.fn(() => {
      throw new Error("the network must not be called in fixture mode");
    });
    vi.stubGlobal("fetch", fetchSpy);

    const refresh = await refreshFeed({ project: "ru.wikipedia" });
    const topics = listTopics();

    expect(refresh.stored).toBeGreaterThanOrEqual(10);
    expect(topics).toHaveLength(refresh.stored);
    for (const topic of topics) {
      expect(topic.views7d).toBeGreaterThan(0);
      expect(topic.daily.length).toBeGreaterThan(0);
      expect(topic.leadMedia?.license).toBeTruthy();
      expect(topic.leadMedia?.filePageUrl).toMatch(/^https:\/\//);
      expect(topic.leadMedia?.thumbUrl).toMatch(/^https:\/\//);
    }

    const view = await loadTopicPage(topics[0].id);
    expect(view?.sources[0]).toMatchObject({ kind: "article" });
    expect(view?.media.length).toBeGreaterThan(0);
    for (const file of view?.media ?? []) {
      expect(file.license).toBeTruthy();
      expect(file.filePageUrl).toMatch(/^https:\/\//);
      expect(file.thumbUrl).toMatch(/^https:\/\//);
    }

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("freezes the trend window on the snapshot capture day", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-20T12:00:00Z"));
      const snapshot = readFixtureSnapshot("ru.wikipedia");
      const lastDay = new Date(`${snapshot.capturedOn}T00:00:00Z`);
      lastDay.setUTCDate(lastDay.getUTCDate() - 1);
      const expectedLastDay = lastDay.toISOString().slice(0, 10);

      await refreshFeed({ project: "ru.wikipedia" });
      const topics = listTopics();

      expect(topics.length).toBeGreaterThanOrEqual(10);
      for (const topic of topics) {
        expect(topic.daily).toHaveLength(10);
        expect(topic.daily.at(-1)?.date).toBe(expectedLastDay);
        expect(topic.views7d).toBeGreaterThan(0);
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it("treats a snapshot with a broken body as a config error, not a source failure", async () => {
    const project = "zz-fixtures-test.wikipedia";
    const fixturesDir = join(process.cwd(), "data", "fixtures");
    const path = join(fixturesDir, `${project}.json`);
    mkdirSync(fixturesDir, { recursive: true });
    writeFileSync(
      path,
      JSON.stringify({
        version: 1,
        project,
        capturedOn: "2026-12-14",
        rankingDate: "2026-12-13",
        ranking: { items: [] },
        extracts: { "Тест": { query: { pages: [{ title: "Тест" }] } } },
        trends: {},
        images: {},
        imageinfo: { pages: [] },
      }),
    );

    try {
      const fetchSpy = vi.fn();
      vi.stubGlobal("fetch", fetchSpy);
      let caught: unknown;

      try {
        await fetchTopicExtract({ title: "Тест", project });
      } catch (error) {
        caught = error;
      }

      expect(caught).toMatchObject({ kind: "config", retryable: false });
      expect(fetchSpy).not.toHaveBeenCalled();

      const appError = toAppError(caught);
      expect(appError).toMatchObject({
        kind: "config",
        retryable: false,
        title: "Снимок фикстур повреждён",
      });
      expect(appError.message).not.toContain("Википедия");
      expect(appError.stage).toBeUndefined();
    } finally {
      rmSync(path, { force: true });
    }
  });

  it("reports a missing fixture as a config error", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    await expect(
      fetchTopicExtract({ title: "Нет такой статьи в снимке", project: "ru.wikipedia" }),
    ).rejects.toMatchObject({ kind: "config", retryable: false });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("rejects an unsupported DATA_MODE instead of going to the network", async () => {
    process.env.DATA_MODE = "offline";
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    await expect(fetchTopPageviews({ project: "ru.wikipedia" })).rejects.toMatchObject({
      kind: "config",
      retryable: false,
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

