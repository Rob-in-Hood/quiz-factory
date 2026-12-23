import { describe, expect, it } from "vitest";
import {
  initialProgress,
  pickNextQuestion,
  recordAnswer,
  targetDifficulty,
  type AdaptationParams,
  type PlayerProgress,
} from "./select";

const PARAMS: AdaptationParams = {
  abilityStart: 2,
  stepUp: 1,
  stepDown: -1,
  difficultyBias: 0,
};

function afterAnswers(answers: readonly boolean[], params: AdaptationParams = PARAMS): PlayerProgress {
  return answers.reduce(
    (progress, correct) => recordAnswer(progress, correct, params),
    initialProgress(params),
  );
}

describe("player adaptation", () => {
  it("starts every attempt at ability_start with no streak", () => {
    expect(initialProgress(PARAMS)).toEqual({ ability: 2, correctStreak: 0 });
  });

  it("clamps a stored ability_start to the 1..3 scale", () => {
    expect(initialProgress({ ...PARAMS, abilityStart: 7 }).ability).toBe(3);
    expect(initialProgress({ ...PARAMS, abilityStart: 0 }).ability).toBe(1);
  });

  it("keeps the ability after one correct answer", () => {
    expect(afterAnswers([true])).toEqual({ ability: 2, correctStreak: 1 });
  });

  it("raises the ability after two correct answers in a row and restarts the streak", () => {
    expect(afterAnswers([true, true])).toEqual({ ability: 3, correctStreak: 0 });
  });

  it("needs two more correct answers for the next step up", () => {
    const progress = afterAnswers([true, true, true]);

    expect(progress).toEqual({ ability: 3, correctStreak: 1 });
  });

  it("lowers the ability after one mistake and clears the streak", () => {
    expect(afterAnswers([true, false])).toEqual({ ability: 1, correctStreak: 0 });
  });

  it("keeps the ability inside 1..3", () => {
    expect(afterAnswers([false, false, false, false]).ability).toBe(1);
    expect(afterAnswers([true, true, true, true, true, true]).ability).toBe(3);
  });

  it("moves the target by the difficulty bias", () => {
    const progress: PlayerProgress = { ability: 2, correctStreak: 0 };

    expect(targetDifficulty(progress, { ...PARAMS, difficultyBias: -1 })).toBe(1);
    expect(targetDifficulty(progress, { ...PARAMS, difficultyBias: 0.5 })).toBe(2.5);
  });

  it("keeps the target inside 1..3", () => {
    expect(targetDifficulty({ ability: 1, correctStreak: 0 }, { ...PARAMS, difficultyBias: -1 })).toBe(1);
    expect(targetDifficulty({ ability: 3, correctStreak: 0 }, { ...PARAMS, difficultyBias: 1 })).toBe(3);
    expect(targetDifficulty({ ability: 3, correctStreak: 0 }, { ...PARAMS, difficultyBias: 9 })).toBe(3);
  });

  it("picks the unused question nearest to the target", () => {
    const questions = [
      { id: 1, difficulty: 1 },
      { id: 2, difficulty: 3 },
      { id: 3, difficulty: 2 },
    ];

    expect(pickNextQuestion(questions, 2.9)?.id).toBe(2);
    expect(pickNextQuestion(questions, 1.2)?.id).toBe(1);
    expect(pickNextQuestion(questions, 2)?.id).toBe(3);
  });

  it("keeps the order it came in when two questions are equally far", () => {
    const questions = [
      { id: 1, difficulty: 1 },
      { id: 2, difficulty: 3 },
    ];

    expect(pickNextQuestion(questions, 2)?.id).toBe(1);
    expect(pickNextQuestion([...questions].reverse(), 2)?.id).toBe(2);
  });

  it("returns null when no question is left", () => {
    expect(pickNextQuestion([], 2)).toBeNull();
  });
});
