import { describe, expect, it } from "vitest";
import { QUIZ_STRATEGIES } from "./consts";
import {
  maxAnswerPoints,
  paysDifficultyBonus,
  scoreAnswer,
  scorePercent,
  summarizeAttempt,
} from "./scoring";

describe("paysDifficultyBonus", () => {
  it("belongs to the mixed quiz alone", () => {
    expect(paysDifficultyBonus(QUIZ_STRATEGIES.mixed)).toBe(true);
    expect(paysDifficultyBonus(QUIZ_STRATEGIES.guessByImage)).toBe(false);
    expect(paysDifficultyBonus(QUIZ_STRATEGIES.leadFacts)).toBe(false);
    expect(paysDifficultyBonus(QUIZ_STRATEGIES.clozeNumbers)).toBe(false);
    expect(paysDifficultyBonus(QUIZ_STRATEGIES.trueOrMyth)).toBe(false);
  });
});

describe("scoreAnswer", () => {
  it("pays one point for a correct answer and nothing for a mistake", () => {
    const flat = QUIZ_STRATEGIES.leadFacts;

    expect(
      scoreAnswer(flat, { correct: true, questionDifficulty: 3, targetDifficulty: 1 }),
    ).toBe(1);
    expect(
      scoreAnswer(flat, { correct: false, questionDifficulty: 3, targetDifficulty: 1 }),
    ).toBe(0);
  });

  it("adds the half-point on the mixed quiz only above the target difficulty", () => {
    const mixed = QUIZ_STRATEGIES.mixed;

    expect(
      scoreAnswer(mixed, { correct: true, questionDifficulty: 3, targetDifficulty: 2 }),
    ).toBe(1.5);
    // A question at the target is not harder than it.
    expect(
      scoreAnswer(mixed, { correct: true, questionDifficulty: 2, targetDifficulty: 2 }),
    ).toBe(1);
    expect(
      scoreAnswer(mixed, { correct: true, questionDifficulty: 1, targetDifficulty: 2 }),
    ).toBe(1);
    expect(
      scoreAnswer(mixed, { correct: false, questionDifficulty: 3, targetDifficulty: 2 }),
    ).toBe(0);
  });
});

describe("maxAnswerPoints", () => {
  it("matches the points a correct answer earns at its target", () => {
    const question = { questionDifficulty: 3, targetDifficulty: 2 };

    expect(maxAnswerPoints(QUIZ_STRATEGIES.mixed, question)).toBe(1.5);
    expect(maxAnswerPoints(QUIZ_STRATEGIES.clozeNumbers, question)).toBe(1);
  });
});

describe("summarizeAttempt", () => {
  it("sums points, the maximum, accuracy and the percent of it", () => {
    const summary = summarizeAttempt(QUIZ_STRATEGIES.mixed, [
      { correct: true, questionDifficulty: 3, targetDifficulty: 2 },
      { correct: true, questionDifficulty: 3, targetDifficulty: 3 },
      { correct: false, questionDifficulty: 3, targetDifficulty: 1 },
    ]);

    expect(summary.score).toBe(2.5);
    expect(summary.total).toBe(4);
    expect(summary.accuracy).toBeCloseTo(2 / 3);
    expect(summary.percent).toBe(63);
  });

  it("counts a flat quiz at one point per question", () => {
    const summary = summarizeAttempt(QUIZ_STRATEGIES.trueOrMyth, [
      { correct: true, questionDifficulty: 2, targetDifficulty: 1 },
      { correct: false, questionDifficulty: 2, targetDifficulty: 2 },
    ]);

    expect(summary).toEqual({ score: 1, total: 2, accuracy: 0.5, percent: 50 });
  });

  it("returns zeros when nothing was asked", () => {
    expect(summarizeAttempt(QUIZ_STRATEGIES.mixed, [])).toEqual({
      score: 0,
      total: 0,
      accuracy: 0,
      percent: 0,
    });
  });
});

describe("scorePercent", () => {
  it("rounds to a whole percent and treats an empty maximum as zero", () => {
    expect(scorePercent(1.5, 2)).toBe(75);
    expect(scorePercent(0, 0)).toBe(0);
  });
});
