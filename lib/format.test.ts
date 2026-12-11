import { describe, expect, it } from "vitest";
import {
  formatCount,
  formatDayRange,
  formatRankingDate,
  formatScore,
  formatTrendValue,
  wikiArticleUrl,
} from "./format";

describe("formatCount", () => {
  it("groups thousands with a non-breaking space", () => {
    expect(formatCount(9480)).toBe("9\u00A0480");
    expect(formatCount(1_234_567)).toBe("1\u00A0234\u00A0567");
  });

  it("keeps small numbers as they are", () => {
    expect(formatCount(0)).toBe("0");
    expect(formatCount(42)).toBe("42");
  });

  it("rounds a fraction instead of printing it", () => {
    expect(formatCount(24211.3)).toBe("24\u00A0211");
  });
});

describe("formatTrendValue", () => {
  it("prints the sign next to the number", () => {
    expect(formatTrendValue(0.342)).toBe("+34%");
    expect(formatTrendValue(-0.05)).toBe("−5%");
    expect(formatTrendValue(0)).toBe("0%");
  });

  it("keeps a percent up to a doubling", () => {
    expect(formatTrendValue(1)).toBe("+100%");
    expect(formatTrendValue(-0.72)).toBe("−72%");
  });

  it("prints a spike as a factor", () => {
    expect(formatTrendValue(21.02)).toBe("×22");
    expect(formatTrendValue(28.69)).toBe("×29,7");
    expect(formatTrendValue(1.5)).toBe("×2,5");
  });
});

describe("formatScore", () => {
  it("maps the 0..1 score onto 0..100", () => {
    expect(formatScore(0.8436)).toBe("84");
    expect(formatScore(1)).toBe("100");
    expect(formatScore(0)).toBe("0");
  });

  it("stays inside the scale on a broken value", () => {
    expect(formatScore(1.4)).toBe("100");
    expect(formatScore(-0.2)).toBe("0");
  });
});

describe("formatRankingDate", () => {
  it("writes the day in Russian", () => {
    expect(formatRankingDate("2026-12-09")).toBe("9 декабря 2026");
  });

  it("prints an unusable value as received", () => {
    expect(formatRankingDate("2026-13-01")).toBe("2026-13-01");
    expect(formatRankingDate("yesterday")).toBe("yesterday");
  });
});

describe("formatDayRange", () => {
  it("joins the days of one month", () => {
    expect(formatDayRange(["2026-12-01", "2026-12-03", "2026-12-07"])).toBe("1–7 дек");
  });

  it("names both months when the week crosses a border", () => {
    expect(formatDayRange(["2026-11-28", "2026-12-01", "2026-12-04"])).toBe("28 ноя — 4 дек");
  });

  it("keeps a single day short", () => {
    expect(formatDayRange(["2026-12-09"])).toBe("9 дек");
  });

  it("returns nothing for an empty or broken series", () => {
    expect(formatDayRange([])).toBe("");
    expect(formatDayRange(["yesterday", "2026-12-09"])).toBe("");
  });
});

describe("wikiArticleUrl", () => {
  it("turns a title into a wiki address", () => {
    expect(wikiArticleUrl("ru.wikipedia", "Main Page")).toBe(
      "https://ru.wikipedia.org/wiki/Main_Page",
    );
  });

  it("encodes Cyrillic and keeps the underscore", () => {
    expect(wikiArticleUrl("ru.wikipedia", "8 марта")).toBe(
      `https://ru.wikipedia.org/wiki/${encodeURIComponent("8_марта")}`,
    );
  });
});
