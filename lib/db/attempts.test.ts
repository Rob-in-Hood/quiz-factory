import { describe, expect, it } from "vitest";
import { listAttempts, saveAttempt } from "./attempts";
import { listQuestions } from "./questions";
import { seedQuiz, useTestDatabase } from "./test-support";

useTestDatabase();

describe("attempt storage", () => {
  it("saves a finished attempt with its answers in the order they were given", () => {
    const { quiz } = seedQuiz(2);
    const [first, second] = listQuestions(quiz.id);

    const saved = saveAttempt({
      quizId: quiz.id,
      startedAt: "2026-12-23T10:00:00.000Z",
      finishedAt: "2026-12-23T10:02:00.000Z",
      score: 1.5,
      total: 2,
      accuracy: 0.5,
      finalDifficulty: 1,
      answers: [
        {
          questionId: first.id,
          optionId: first.options[0].id,
          isCorrect: true,
          difficultyAt: 2,
          msSpent: 1200,
        },
        {
          questionId: second.id,
          optionId: second.options[1].id,
          isCorrect: false,
          difficultyAt: 2,
          msSpent: 800,
        },
      ],
    });

    expect(saved).toMatchObject({
      quizId: quiz.id,
      startedAt: "2026-12-23T10:00:00.000Z",
      finishedAt: "2026-12-23T10:02:00.000Z",
      score: 1.5,
      total: 2,
      accuracy: 0.5,
      finalDifficulty: 1,
    });
    expect(saved.answers).toHaveLength(2);
    expect(saved.answers[0]).toMatchObject({
      attemptId: saved.id,
      questionId: first.id,
      optionId: first.options[0].id,
      isCorrect: true,
      difficultyAt: 2,
      msSpent: 1200,
    });
    expect(saved.answers[1]).toMatchObject({
      attemptId: saved.id,
      questionId: second.id,
      optionId: second.options[1].id,
      isCorrect: false,
      difficultyAt: 2,
      msSpent: 800,
    });
    expect(listAttempts(quiz.id)).toEqual([saved]);
  });

  it("lists the attempts of one quiz newest first and keeps other quizzes apart", () => {
    const { quiz } = seedQuiz(1);
    const { quiz: otherQuiz } = seedQuiz(1);
    const [first] = listQuestions(quiz.id);
    const [foreign] = listQuestions(otherQuiz.id);

    const answer = {
      questionId: first.id,
      optionId: first.options[0].id,
      isCorrect: true,
      difficultyAt: 2,
      msSpent: 500,
    };
    const newer = saveAttempt({
      quizId: quiz.id,
      startedAt: "2026-12-23T10:04:00.000Z",
      finishedAt: "2026-12-23T10:05:00.000Z",
      score: 1,
      total: 1,
      accuracy: 1,
      finalDifficulty: 2,
      answers: [answer],
    });
    const older = saveAttempt({
      quizId: quiz.id,
      startedAt: "2026-12-23T10:00:00.000Z",
      finishedAt: "2026-12-23T10:01:00.000Z",
      score: 1,
      total: 1,
      accuracy: 1,
      finalDifficulty: 2,
      answers: [answer],
    });
    saveAttempt({
      quizId: otherQuiz.id,
      startedAt: "2026-12-23T10:06:00.000Z",
      finishedAt: "2026-12-23T10:07:00.000Z",
      score: 1,
      total: 1,
      accuracy: 1,
      finalDifficulty: 2,
      answers: [
        {
          questionId: foreign.id,
          optionId: foreign.options[0].id,
          isCorrect: true,
          difficultyAt: 2,
          msSpent: 200,
        },
      ],
    });

    const attempts = listAttempts(quiz.id);
    expect(attempts.map((attempt) => attempt.id)).toEqual([newer.id, older.id]);
    expect(attempts[0].answers).toEqual(newer.answers);
    expect(listAttempts(otherQuiz.id)).toHaveLength(1);
  });

  it("refuses an attempt for a quiz that does not exist", () => {
    expect(() =>
      saveAttempt({
        quizId: 999,
        startedAt: "2026-12-23T10:00:00.000Z",
        finishedAt: "2026-12-23T10:01:00.000Z",
        score: 1,
        total: 1,
        accuracy: 1,
        finalDifficulty: 2,
        answers: [],
      }),
    ).toThrow();
  });
});
