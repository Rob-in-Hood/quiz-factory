import { describe, expect, it } from "vitest";
import { QUIZ_STRATEGIES } from "./consts";
import type { PlayerQuestion } from "./player";
import type { PlayerRun } from "./player-run";
import { buildQuizResult } from "./result";

function question(id: number, overrides: Partial<PlayerQuestion> = {}): PlayerQuestion {
  return {
    id,
    prompt: `Вопрос ${id}`,
    quote: `Цитата ${id}`,
    difficulty: 2,
    source: { title: "Тема", url: "https://ru.wikipedia.org/wiki/Тема" },
    media: null,
    options: [
      { id: id * 10 + 1, text: `Верно ${id}`, isCorrect: true },
      { id: id * 10 + 2, text: `Неверно ${id}`, isCorrect: false },
    ],
    ...overrides,
  };
}

function run(answers: PlayerRun["answers"]): PlayerRun {
  return { quizId: 7, answers };
}

describe("buildQuizResult", () => {
  it("scores a flat quiz and reviews the answers in the order they were given", () => {
    const questions = [question(1), question(2, { difficulty: 1 })];
    const result = buildQuizResult(
      QUIZ_STRATEGIES.leadFacts,
      questions,
      run([
        { questionId: 2, optionId: 22, targetDifficulty: 2, msSpent: 900 },
        { questionId: 1, optionId: 11, targetDifficulty: 2, msSpent: 400 },
      ]),
    );

    expect(result.summary).toEqual({ score: 1, total: 2, accuracy: 0.5, percent: 50 });
    expect(result.answers).toHaveLength(2);

    expect(result.answers[0]).toMatchObject({
      question: { id: 2, prompt: "Вопрос 2", quote: "Цитата 2" },
      chosenText: "Неверно 2",
      correctText: "Верно 2",
      isCorrect: false,
      points: 0,
    });
    expect(result.answers[1]).toMatchObject({
      question: { id: 1 },
      chosenText: "Верно 1",
      isCorrect: true,
      points: 1,
    });
  });

  it("pays the half-point of the mixed quiz only above the target difficulty", () => {
    const questions = [question(1, { difficulty: 3 }), question(2, { difficulty: 3 })];
    const answers = run([
      { questionId: 1, optionId: 11, targetDifficulty: 2, msSpent: 0 },
      { questionId: 2, optionId: 21, targetDifficulty: 3, msSpent: 0 },
    ]);

    const mixed = buildQuizResult(QUIZ_STRATEGIES.mixed, questions, answers);
    expect(mixed.answers.map((answer) => answer.points)).toEqual([1.5, 1]);
    expect(mixed.summary).toEqual({ score: 2.5, total: 2.5, accuracy: 1, percent: 100 });

    const flat = buildQuizResult(QUIZ_STRATEGIES.trueOrMyth, questions, answers);
    expect(flat.answers.map((answer) => answer.points)).toEqual([1, 1]);
    expect(flat.summary).toEqual({ score: 2, total: 2, accuracy: 1, percent: 100 });
  });

  it("counts a wrong answer on the mixed quiz as nothing out of the full maximum", () => {
    const result = buildQuizResult(
      QUIZ_STRATEGIES.mixed,
      [question(1, { difficulty: 3 })],
      run([{ questionId: 1, optionId: 12, targetDifficulty: 2, msSpent: 0 }]),
    );

    expect(result.answers[0]).toMatchObject({ isCorrect: false, points: 0 });
    expect(result.summary).toEqual({ score: 0, total: 1.5, accuracy: 0, percent: 0 });
  });

  it("keeps an answer readable when its option is no longer in the question", () => {
    const result = buildQuizResult(
      QUIZ_STRATEGIES.clozeNumbers,
      [question(1)],
      run([{ questionId: 1, optionId: 999, targetDifficulty: 2, msSpent: 0 }]),
    );

    expect(result.answers[0]).toMatchObject({
      chosenText: null,
      correctText: "Верно 1",
      isCorrect: false,
      points: 0,
    });
  });

  it("leaves out an answer to a question that is not in the quiz", () => {
    const result = buildQuizResult(
      QUIZ_STRATEGIES.guessByImage,
      [question(1)],
      run([
        { questionId: 1, optionId: 11, targetDifficulty: 2, msSpent: 0 },
        { questionId: 99, optionId: 991, targetDifficulty: 2, msSpent: 0 },
      ]),
    );

    expect(result.answers.map((answer) => answer.question.id)).toEqual([1]);
    expect(result.summary).toEqual({ score: 1, total: 1, accuracy: 1, percent: 100 });
  });

  it("returns zeros for an empty run", () => {
    const result = buildQuizResult(QUIZ_STRATEGIES.mixed, [question(1)], run([]));

    expect(result.answers).toEqual([]);
    expect(result.summary).toEqual({ score: 0, total: 0, accuracy: 0, percent: 0 });
  });
});
