import { describe, expect, it } from "vitest";
import {
  formatCount,
  formatDayRange,
  formatPointCount,
  formatPoints,
  formatQuestionCount,
  formatRankingDate,
  formatSigned,
  formatTimestamp,
  formatTrendValue,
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

describe("formatQuestionCount", () => {
  it("takes the plural the count asks for", () => {
    expect(formatQuestionCount(1)).toBe("1 вопрос");
    expect(formatQuestionCount(2)).toBe("2 вопроса");
    expect(formatQuestionCount(4)).toBe("4 вопроса");
    expect(formatQuestionCount(5)).toBe("5 вопросов");
    expect(formatQuestionCount(0)).toBe("0 вопросов");
  });

  it("keeps the teens on the many form", () => {
    expect(formatQuestionCount(11)).toBe("11 вопросов");
    expect(formatQuestionCount(12)).toBe("12 вопросов");
    expect(formatQuestionCount(21)).toBe("21 вопрос");
    expect(formatQuestionCount(22)).toBe("22 вопроса");
    expect(formatQuestionCount(111)).toBe("111 вопросов");
  });
});

describe("formatPoints and formatPointCount", () => {
  it("prints points with a decimal comma and no trailing zero", () => {
    expect(formatPoints(0)).toBe("0");
    expect(formatPoints(1)).toBe("1");
    expect(formatPoints(1.5)).toBe("1,5");
  });

  it("takes the plural the count asks for", () => {
    expect(formatPointCount(0)).toBe("0 баллов");
    expect(formatPointCount(1)).toBe("1 балл");
    expect(formatPointCount(2)).toBe("2 балла");
    expect(formatPointCount(5)).toBe("5 баллов");
    expect(formatPointCount(11)).toBe("11 баллов");
    expect(formatPointCount(21)).toBe("21 балл");
  });

  it("keeps a half-point on the genitive singular", () => {
    expect(formatPointCount(0.5)).toBe("0,5 балла");
    expect(formatPointCount(1.5)).toBe("1,5 балла");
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

describe("formatTimestamp", () => {
  it("writes the day in Russian and keeps the time in UTC", () => {
    expect(formatTimestamp("2026-12-23T10:05:00.000Z")).toBe("23 декабря 2026, 10:05 UTC");
  });

  it("prints an unusable value as received", () => {
    expect(formatTimestamp("2026-13-01T10:00:00.000Z")).toBe("2026-13-01T10:00:00.000Z");
    expect(formatTimestamp("yesterday")).toBe("yesterday");
  });
});

describe("formatSigned", () => {
  it("puts a plus before a positive value and a real minus before a negative one", () => {
    expect(formatSigned(1)).toBe("+1");
    expect(formatSigned(0.5)).toBe("+0,5");
    expect(formatSigned(-1)).toBe("−1");
    expect(formatSigned(-0.5)).toBe("−0,5");
  });

  it("leaves zero bare", () => {
    expect(formatSigned(0)).toBe("0");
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
