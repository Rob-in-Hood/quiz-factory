import { POPULARITY } from "./consts";

/** What the popularity rule reads from a topic. Plan §6.1. */
export type PopularityTopic = {
  views7d: number;
  trendPct: number;
  rank: number | null;
};

/** Weighted contributions that add up to `popularity`, so the feed can explain the score. */
export type PopularityBreakdown = {
  views: number;
  trend: number;
  rank: number;
};

export type PopularityResult = {
  popularity: number;
  breakdown: PopularityBreakdown;
};

/**
 * Popularity is relative to the batch it is computed for: the views term is a
 * min–max of the 7-day totals, so a feed scores the same set it shows.
 */
export function computePopularity(topics: PopularityTopic[]): PopularityResult[] {
  if (topics.length === 0) return [];

  const counts = topics.map((topic) => Math.max(0, topic.views7d));
  const min = Math.min(...counts);
  const max = Math.max(...counts);
  const spread = max - min;

  return topics.map((topic, index) => {
    const breakdown: PopularityBreakdown = {
      views: round(POPULARITY.weights.views * (spread > 0 ? (counts[index] - min) / spread : 0)),
      trend: round(POPULARITY.weights.trend * normalizeTrend(topic.trendPct)),
      rank: round(POPULARITY.weights.rank * normalizeRank(topic.rank)),
    };

    return {
      popularity: round(breakdown.views + breakdown.trend + breakdown.rank),
      breakdown,
    };
  });
}

/** +34% is above neutral and −34% is below it; a spike stops at ±100%. */
function normalizeTrend(trendPct: number): number {
  const clamped = clamp(trendPct, -POPULARITY.trendClamp, POPULARITY.trendClamp);
  return clamped / (2 * POPULARITY.trendClamp) + 0.5;
}

/** A topic outside the daily top has no rank to show, so the term says nothing. */
function normalizeRank(rank: number | null): number {
  if (rank === null) return 0;
  return clamp(1 - rank / POPULARITY.rankScale, 0, 1);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function round(value: number, precision: number = POPULARITY.precision): number {
  const factor = 10 ** precision;
  return Math.round(value * factor) / factor;
}
