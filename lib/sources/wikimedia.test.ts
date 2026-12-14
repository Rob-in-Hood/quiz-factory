import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./cache", () => ({
  readCache: () => undefined,
  writeCache: () => undefined,
}));

import { resetThrottle, windowEndsAt } from "./throttle";
import {
  assertWikiProject,
  computeTrend,
  fetchDailyViews,
  fetchTopicExtract,
  fetchTopicMedia,
  fetchTopPageviews,
  retryDelayMs,
  WikimediaError,
} from "./wikimedia";
import type { DailyViews } from "../types";

beforeEach(() => {
  resetThrottle();
});

afterEach(() => {
  vi.unstubAllGlobals();
  resetThrottle();
});

type Handler = (url: string) => Response;

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(headers),
    json: async () => body,
  } as unknown as Response;
}

function stubFetch(handler: Handler): string[] {
  const urls: string[] = [];
  vi.stubGlobal("fetch", async (input: string | URL) => {
    const url = String(input);
    urls.push(url);
    return handler(url);
  });
  return urls;
}

function topBody(date: string) {
  const [year, month, day] = date.split("-");

  return {
    items: [
      {
        project: "ru.wikipedia",
        year,
        month,
        day,
        articles: [
          { article: "Second", views: 10, rank: 2 },
          { article: "First", views: 20, rank: 1 },
          { article: "Silent", views: 0, rank: 3 },
        ],
      },
    ],
  };
}

describe("retryDelayMs", () => {
  it("backs off exponentially without Retry-After", () => {
    expect(retryDelayMs(0, undefined)).toBe(400);
    expect(retryDelayMs(1, undefined)).toBe(800);
  });

  it("takes the server's number as it is", () => {
    expect(retryDelayMs(0, 1_000)).toBe(1_000);
    expect(retryDelayMs(0, 3_600_000)).toBe(3_600_000);
  });
});

describe("throttle", () => {
  it("closes the host for the time the server named", async () => {
    stubFetch(() => json({}, 429, { "retry-after": "0.05" }));
    const started = Date.now();

    await expect(fetchTopPageviews({ project: "ru.wikipedia" })).rejects.toMatchObject({
      status: 429,
    });

    expect(Date.now() - started).toBeGreaterThanOrEqual(90);
    expect(windowEndsAt("wikimedia.org")).toBeGreaterThan(0);
  });
});

describe("project validation", () => {
  it("rejects an unsupported project before a request", async () => {
    const urls = stubFetch(() => json({}));

    await expect(fetchTopPageviews({ project: "nope" })).rejects.toMatchObject({ kind: "config" });
    expect(urls).toHaveLength(0);
    expect(assertWikiProject("ru.wikipedia")).toBe("ru.wikipedia");
  });
});

describe("fetchTopPageviews", () => {
  it("falls back to an older day and trusts the payload date", async () => {
    const urls = stubFetch(() => (urls.length === 1 ? json({}, 404) : json(topBody("2026-12-07"))));

    const top = await fetchTopPageviews({ project: "ru.wikipedia" });

    expect(top.date).toBe("2026-12-07");
    expect(top.articles.map((article) => article.title)).toEqual(["First", "Second"]);
    expect(urls).toHaveLength(2);
  });

  it("does not probe an unpublished day twice", async () => {
    const urls = stubFetch(() => (urls.length === 1 ? json({}, 404) : json(topBody("2026-12-07"))));

    await fetchTopPageviews({ project: "de.wikipedia" });
    await fetchTopPageviews({ project: "de.wikipedia" });

    expect(urls).toHaveLength(3);
    expect(urls[2]).toBe(urls[1]);
    expect(urls.filter((url) => url === urls[0])).toHaveLength(1);
  });

  it("treats an empty ranking as not published yet", async () => {
    const urls = stubFetch(() => json({ items: [] }));

    await expect(
      fetchTopPageviews({ project: "fr.wikipedia", date: "2026-12-08" }),
    ).rejects.toMatchObject({ kind: "missing", retryable: true });
    expect(urls).toHaveLength(1);
  });
});

describe("fetchDailyViews", () => {
  it("fills missing days with zeros", async () => {
    stubFetch(() => json({ items: [{ timestamp: "2026120700", views: 5 }] }));

    const days = await fetchDailyViews({
      title: "T",
      start: "2026-12-06",
      end: "2026-12-08",
      project: "ru.wikipedia",
    });

    expect(days).toEqual([
      { date: "2026-12-06", views: 0 },
      { date: "2026-12-07", views: 5 },
      { date: "2026-12-08", views: 0 },
    ]);
  });

  it("returns zeros when the article has no statistics", async () => {
    stubFetch(() => json({}, 404));

    const days = await fetchDailyViews({
      title: "New article",
      start: "2026-12-07",
      end: "2026-12-08",
      project: "ru.wikipedia",
    });

    expect(days).toEqual([
      { date: "2026-12-07", views: 0 },
      { date: "2026-12-08", views: 0 },
    ]);
  });

  it("rejects a malformed date before a request", async () => {
    const urls = stubFetch(() => json({}));

    await expect(
      fetchDailyViews({ title: "T", start: "07.12.2026", end: "2026-12-08" }),
    ).rejects.toMatchObject({ kind: "config" });
    expect(urls).toHaveLength(0);
  });
});

describe("fetchTopicExtract", () => {
  it("reports a missing article without retries", async () => {
    const urls = stubFetch(() =>
      json({ query: { pages: [{ title: "Gone", ns: 0, missing: true }] } }),
    );

    await expect(fetchTopicExtract({ title: "Gone" })).rejects.toMatchObject({
      kind: "missing",
      retryable: false,
    });
    expect(urls).toHaveLength(1);
  });

  it("keeps the namespace of the page", async () => {
    stubFetch(() => json({ query: { pages: [{ title: "Служебная:Поиск", ns: -1 }] } }));

    await expect(fetchTopicExtract({ title: "Служебная:Поиск" })).resolves.toMatchObject({
      namespaceId: -1,
    });
  });
});

function imagesBody(titles: string[]) {
  return {
    query: {
      pages: [
        {
          title: "Topic",
          images: titles.map((title) => ({ title, ns: 6 })),
        },
      ],
    },
  };
}

function infoPage(title: string, options: { thumburl?: string | null } = {}) {
  return {
    title,
    imageinfo: [
      {
        descriptionurl: `https://commons.wikimedia.org/wiki/${title}`,
        mime: "image/jpeg",
        width: 1200,
        thumburl:
          options.thumburl === undefined
            ? `https://thumb.wikimedia.org/${encodeURIComponent(title)}`
            : options.thumburl,
        extmetadata: {
          LicenseShortName: { value: "CC BY-SA 3.0" },
          Artist: { value: "Commons author" },
        },
      },
    ],
  };
}

function respondByTitles(url: string): Response {
  const titles = new URL(url).searchParams.get("titles")?.split("|") ?? [];
  return json({ query: { pages: titles.map((title) => infoPage(title)) } });
}

describe("fetchTopicMedia", () => {
  it("fetches the lead file even when it is outside the article image list", async () => {
    const files = Array.from({ length: 40 }, (_, index) => `Файл:Photo ${index}.jpg`);
    const urls = stubFetch((url) =>
      url.includes("prop=images") ? json(imagesBody(files)) : respondByTitles(url),
    );

    const media = await fetchTopicMedia({ title: "Topic", leadImageName: "Lead_portrait.jpg" });

    const firstChunk = new URL(urls[1]).searchParams.get("titles");
    expect(firstChunk).toContain("File:Lead_portrait.jpg");
    expect(media[0].isLead).toBe(true);
    expect(media[0].fileTitle).toBe("File:Lead_portrait.jpg");
    expect(media).toHaveLength(6);
  });

  it("drops one unusable file instead of the whole batch", async () => {
    stubFetch((url) =>
      url.includes("prop=images")
        ? json(imagesBody(["Файл:A.jpg", "Файл:B.jpg"]))
        : json({
            query: { pages: [infoPage("File:A.jpg"), infoPage("File:B.jpg", { thumburl: null })] },
          }),
    );

    const media = await fetchTopicMedia({ title: "Topic" });

    expect(media.map((entry) => entry.fileTitle)).toEqual(["File:A.jpg"]);
  });

  it("keeps the files of a successful chunk", async () => {
    const files = Array.from({ length: 6 }, (_, index) => `Файл:F${index}.jpg`);
    let infoCalls = 0;
    stubFetch((url) => {
      if (url.includes("prop=images")) return json(imagesBody(files));
      infoCalls += 1;
      return infoCalls === 2 ? json({}, 404) : respondByTitles(url);
    });

    const media = await fetchTopicMedia({ title: "Topic" });

    expect(media).toHaveLength(5);
  });

  it("does not retry a response that does not match the schema", async () => {
    let infoCalls = 0;
    stubFetch((url) => {
      if (url.includes("prop=images")) return json(imagesBody(["Файл:A.jpg"]));
      infoCalls += 1;
      return json({ unexpected: true });
    });

    await expect(fetchTopicMedia({ title: "Topic" })).rejects.toBeInstanceOf(WikimediaError);
    expect(infoCalls).toBe(1);
  });

  it("asks for fewer files when the caller only needs a count", async () => {
    const files = Array.from({ length: 40 }, (_, index) => `Файл:Photo ${index}.jpg`);
    const urls = stubFetch((url) =>
      url.includes("prop=images") ? json(imagesBody(files)) : respondByTitles(url),
    );

    const media = await fetchTopicMedia({ title: "Topic", limit: 1, candidates: 5 });

    expect(urls.filter((url) => url.includes("prop=imageinfo"))).toHaveLength(1);
    expect(media).toHaveLength(1);
  });
});


const REAL_SERIES: DailyViews[] = [
  { date: "2026-11-29", views: 5874 },
  { date: "2026-11-30", views: 5540 },
  { date: "2026-12-01", views: 6074 },
  { date: "2026-12-02", views: 5523 },
  { date: "2026-12-03", views: 7705 },
  { date: "2026-12-04", views: 7434 },
  { date: "2026-12-05", views: 11562 },
  { date: "2026-12-06", views: 44642 },
  { date: "2026-12-07", views: 16232 },
  { date: "2026-12-08", views: 11760 },
];

describe("computeTrend", () => {
  it("matches a cached ru.wikipedia series", () => {
    expect(computeTrend(REAL_SERIES)).toMatchObject({
      views7d: 104858,
      trendPct: 2.4092,
      hasBaseline: true,
      recentMean: 24211.3,
      previousWeekMean: 7101.7,
    });
  });

  it("has no baseline on an empty series", () => {
    expect(computeTrend([])).toEqual({
      views7d: 0,
      trendPct: 0,
      hasBaseline: false,
      recentMean: 0,
      previousWeekMean: 0,
      daily: [],
    });
  });

  it("has no baseline when only recent days exist", () => {
    const trend = computeTrend(REAL_SERIES.slice(-3));

    expect(trend.hasBaseline).toBe(false);
    expect(trend.trendPct).toBe(0);
    expect(trend.views7d).toBe(72634);
    expect(trend.daily).toHaveLength(3);
  });

  it("keeps the last ten days and sorts the input", () => {
    const longer: DailyViews[] = [
      { date: "2026-11-27", views: 1000 },
      { date: "2026-11-28", views: 2000 },
      ...REAL_SERIES,
    ];
    const trend = computeTrend([...longer].reverse());

    expect(trend).toEqual(computeTrend(longer));
    expect(trend.daily).toHaveLength(10);
    expect(trend.daily[0].date).toBe("2026-11-29");
    expect(trend.daily.at(-1)?.date).toBe("2026-12-08");
  });

  it("does not divide by a zero baseline", () => {
    const quiet: DailyViews[] = Array.from({ length: 9 }, (_, index) => ({
      date: `2026-12-0${index + 1}`,
      views: 0,
    }));
    const trend = computeTrend([...quiet, { date: "2026-12-10", views: 12 }]);

    expect(trend.hasBaseline).toBe(false);
    expect(trend.trendPct).toBe(0);
    expect(trend.recentMean).toBeGreaterThan(0);
  });
});

