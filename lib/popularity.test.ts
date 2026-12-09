import { describe, expect, it } from "vitest";
import { computePopularity, type PopularityTopic } from "./popularity";

/** Plan §6.1: 0.5·views + 0.3·trend + 0.2·rank, every term normalized to 0..1. */

function topic(views7d: number, trendPct: number, rank: number | null): PopularityTopic {
  return { views7d, trendPct, rank };
}

describe("computePopularity", () => {
  it("scores a worked example by hand", () => {
    const results = computePopularity([
      topic(9000, 0.5, 10),
      topic(4000, 0, 50),
      topic(1000, -0.5, 250),
    ]);

    expect(results).toEqual([
      { popularity: 0.905, breakdown: { views: 0.5, trend: 0.225, rank: 0.18 } },
      { popularity: 0.4375, breakdown: { views: 0.1875, trend: 0.15, rank: 0.1 } },
      { popularity: 0.075, breakdown: { views: 0, trend: 0.075, rank: 0 } },
    ]);
  });

  it("puts the strongest topic first and the weakest last", () => {
    const results = computePopularity([
      topic(1000, -0.4, 300),
      topic(9000, 0.6, 3),
      topic(4000, 0.1, 40),
    ]);

    expect(results.map((result) => result.breakdown.views)).toEqual([0, 0.5, 0.1875]);
    expect(results[1].popularity).toBeGreaterThan(results[2].popularity);
    expect(results[2].popularity).toBeGreaterThan(results[0].popularity);
  });

  it("adds up to the score: the breakdown explains the popularity", () => {
    const results = computePopularity([
      topic(104858, 2.4092, 10),
      topic(9480, 0.34, 87),
      topic(731, 0, null),
    ]);

    for (const { popularity, breakdown } of results) {
      // The sum is rounded to the same four decimals as the score.
      expect(breakdown.views + breakdown.trend + breakdown.rank).toBeCloseTo(popularity, 4);
    }
  });

  it("gives each term its weight from plan §6.1", () => {
    const [best] = computePopularity([topic(1000, 0.34, 1), topic(0, 0, null)]);

    expect(best.breakdown).toEqual({ views: 0.5, trend: 0.201, rank: 0.198 });
    expect(best.popularity).toBe(0.899);
  });

  it("clamps the trend at ±100%, so a spike cannot dominate", () => {
    const results = computePopularity([
      topic(1000, 2.4092, 1),
      topic(0, -3, null),
    ]);

    expect(results[0].breakdown.trend).toBe(0.3);
    expect(results[1].breakdown.trend).toBe(0);
  });

  it("leaves the trend neutral on a day without change", () => {
    const [flat] = computePopularity([topic(1000, 0, 10)]);

    expect(flat.breakdown.trend).toBe(0.15);
  });

  it("scores a missing rank as zero and a rank above one hundred as zero", () => {
    const results = computePopularity([
      topic(0, 0, null),
      topic(0, 0, 250),
      topic(0, 0, 1),
    ]);

    expect(results.map((result) => result.breakdown.rank)).toEqual([0, 0, 0.198]);
  });

  it("gives equal views no advantage over each other", () => {
    const results = computePopularity([topic(500, 0, 10), topic(500, 0, 20)]);

    expect(results.map((result) => result.breakdown.views)).toEqual([0, 0]);
    expect(results.map((result) => result.popularity)).toEqual([0.33, 0.31]);
    for (const result of results) {
      expect(Number.isFinite(result.popularity)).toBe(true);
    }
  });

  it("scores a single topic without a spread", () => {
    const [only] = computePopularity([topic(9000, 0.5, 10)]);

    expect(only).toEqual({ popularity: 0.405, breakdown: { views: 0, trend: 0.225, rank: 0.18 } });
  });

  it("does not let a negative count skew the scale", () => {
    const results = computePopularity([topic(-50, 0, null), topic(1000, 0, null)]);

    expect(results.map((result) => result.breakdown.views)).toEqual([0, 0.5]);
    expect(results.map((result) => result.popularity)).toEqual([0.15, 0.65]);
  });

  it("returns nothing for an empty batch", () => {
    expect(computePopularity([])).toEqual([]);
  });
});
