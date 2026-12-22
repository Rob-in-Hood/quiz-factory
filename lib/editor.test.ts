import { describe, expect, it } from "vitest";
import { QUIZ_VALIDATION_ISSUES } from "./consts";
import { exactlyOneCorrect, validateQuiz, type ReadinessQuestion } from "./editor";

function question(id: number, overrides: Partial<ReadinessQuestion> = {}): ReadinessQuestion {
  return {
    id,
    sourceId: 1,
    options: [{ isCorrect: true }, { isCorrect: false }],
    ...overrides,
  };
}

describe("exactlyOneCorrect", () => {
  it("accepts one correct option and rejects none or two", () => {
    expect(exactlyOneCorrect([{ isCorrect: true }, { isCorrect: false }])).toBe(true);
    expect(exactlyOneCorrect([{ isCorrect: false }, { isCorrect: false }])).toBe(false);
    expect(exactlyOneCorrect([{ isCorrect: true }, { isCorrect: true }])).toBe(false);
  });
});

describe("validateQuiz", () => {
  it("passes three sourced questions with one correct option each", () => {
    expect(validateQuiz([question(1), question(2), question(3)])).toEqual([]);
  });

  it("asks for at least three questions", () => {
    expect(validateQuiz([question(1), question(2)])).toEqual([
      { code: QUIZ_VALIDATION_ISSUES.fewQuestions },
    ]);
  });

  it("names every question without a source", () => {
    const issues = validateQuiz([
      question(1, { sourceId: null }),
      question(2),
      question(3, { sourceId: null }),
    ]);

    expect(issues).toEqual([
      { code: QUIZ_VALIDATION_ISSUES.unsourcedQuestion, questionId: 1 },
      { code: QUIZ_VALIDATION_ISSUES.unsourcedQuestion, questionId: 3 },
    ]);
  });

  it("names a question with no correct option or with two", () => {
    const none = question(2, {
      options: [{ isCorrect: false }, { isCorrect: false }],
    });
    const two = question(3, {
      options: [{ isCorrect: true }, { isCorrect: true }],
    });

    expect(validateQuiz([question(1), none, two])).toEqual([
      { code: QUIZ_VALIDATION_ISSUES.answerCount, questionId: 2 },
      { code: QUIZ_VALIDATION_ISSUES.answerCount, questionId: 3 },
    ]);
  });
});
