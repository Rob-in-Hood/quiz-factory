import { describe, expect, it } from "vitest";
import { recordAttempt } from "./attempt";
import {
  ADAPTATION_KEYS,
  ADAPTATION_SCOPES,
  LLM_PROVIDERS,
  QUIZ_STRATEGIES,
  type QuizStrategy,
} from "./consts";
import { listAttempts } from "./db/attempts";
import { getDb } from "./db/client";
import { saveTopicSources } from "./db/materials";
import { listQuestions } from "./db/questions";
import { createQuizSet } from "./db/quiz-sets";
import { saveQuiz, type Quiz } from "./db/quizzes";
import {
  ARTICLE_SOURCE,
  FETCHED_AT,
  questionInput,
  seedQuiz,
  topic,
  useTestDatabase,
} from "./db/test-support";
import { saveFeed } from "./db/topics";

useTestDatabase();

const TIMING = {
  startedAt: new Date("2026-12-23T10:00:00.000Z"),
  finishedAt: new Date("2026-12-23T10:02:00.000Z"),
};

/** Викторина одной стратегии, все вопросы которой имеют заданную сложность. */
function seedStrategyQuiz(
  strategy: QuizStrategy,
  difficulty: number,
  questionCount: number,
): Quiz {
  const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);
  const [article] = saveTopicSources(stored.id, [ARTICLE_SOURCE], FETCHED_AT);
  const set = createQuizSet(stored.id, LLM_PROVIDERS.rules, FETCHED_AT);

  return saveQuiz(set.id, {
    title: "Хардкор",
    strategy,
    mechanicMix: { multiple_choice: questionCount },
    difficulty,
    provider: LLM_PROVIDERS.rules,
    questions: Array.from({ length: questionCount }, () =>
      questionInput(article.id, { difficulty }),
    ),
  });
}

describe("recordAttempt", () => {
  it("stores the run with the stored correctness, the score and the answers in order", () => {
    const { quiz } = seedQuiz(2);
    const [first, second] = listQuestions(quiz.id);

    const attempt = recordAttempt(
      {
        quizId: quiz.id,
        answers: [
          { questionId: first.id, optionId: first.options[0].id, msSpent: 1200 },
          { questionId: second.id, optionId: second.options[1].id, msSpent: 800 },
        ],
      },
      TIMING,
    );

    expect(attempt).toMatchObject({
      quizId: quiz.id,
      startedAt: "2026-12-23T10:00:00.000Z",
      finishedAt: "2026-12-23T10:02:00.000Z",
      score: 1,
      total: 2,
      accuracy: 0.5,
      finalDifficulty: 1,
    });
    expect(
      attempt.answers.map((answer) => ({
        attemptId: answer.attemptId,
        questionId: answer.questionId,
        optionId: answer.optionId,
        isCorrect: answer.isCorrect,
        difficultyAt: answer.difficultyAt,
        msSpent: answer.msSpent,
      })),
    ).toEqual([
      {
        attemptId: attempt.id,
        questionId: first.id,
        optionId: first.options[0].id,
        isCorrect: true,
        difficultyAt: 2,
        msSpent: 1200,
      },
      {
        attemptId: attempt.id,
        questionId: second.id,
        optionId: second.options[1].id,
        isCorrect: false,
        difficultyAt: 2,
        msSpent: 800,
      },
    ]);
    expect(listAttempts(quiz.id)).toEqual([attempt]);
  });

  it("pays the mixed bonus from the recomputed target and raises the final difficulty after two correct answers", () => {
    const quiz = seedStrategyQuiz(QUIZ_STRATEGIES.mixed, 3, 2);
    const [first, second] = listQuestions(quiz.id);

    const attempt = recordAttempt(
      {
        quizId: quiz.id,
        answers: [
          { questionId: first.id, optionId: first.options[0].id, msSpent: 1000 },
          { questionId: second.id, optionId: second.options[0].id, msSpent: 1000 },
        ],
      },
      TIMING,
    );

    expect(attempt.score).toBe(3);
    expect(attempt.total).toBe(3);
    expect(attempt.accuracy).toBe(1);
    expect(attempt.answers.map((answer) => answer.difficultyAt)).toEqual([2, 2]);
    expect(attempt.finalDifficulty).toBe(3);
  });

  it("takes the target difficulty from the stored adaptation parameters", () => {
    const quiz = seedStrategyQuiz(QUIZ_STRATEGIES.mixed, 3, 1);
    const [question] = listQuestions(quiz.id);
    getDb()
      .prepare("INSERT INTO adaptation_state (key, scope, value_json, updated_at) VALUES (?, ?, ?, ?)")
      .run(ADAPTATION_KEYS.difficultyBias, ADAPTATION_SCOPES.global, "1", "2026-12-23T00:00:00.000Z");

    const attempt = recordAttempt(
      {
        quizId: quiz.id,
        answers: [{ questionId: question.id, optionId: question.options[0].id, msSpent: 10 }],
      },
      TIMING,
    );

    // ability_start 2 + смещение 1 = 3: сложный вопрос больше не выше цели, поэтому бонуса нет.
    expect(attempt.answers[0].difficultyAt).toBe(3);
    expect(attempt.score).toBe(1);
    expect(attempt.finalDifficulty).toBe(3);
  });

  it("refuses an answer whose question or option is not part of the quiz", () => {
    const { quiz } = seedQuiz(2);
    const { quiz: otherQuiz } = seedQuiz(1);
    const [first, second] = listQuestions(quiz.id);
    const [foreign] = listQuestions(otherQuiz.id);

    expect(() =>
      recordAttempt(
        {
          quizId: quiz.id,
          answers: [{ questionId: foreign.id, optionId: foreign.options[0].id, msSpent: 10 }],
        },
        TIMING,
      ),
    ).toThrow(/not part of quiz/);

    expect(() =>
      recordAttempt(
        {
          quizId: quiz.id,
          answers: [{ questionId: first.id, optionId: second.options[0].id, msSpent: 10 }],
        },
        TIMING,
      ),
    ).toThrow(/not part of question/);

    expect(listAttempts(quiz.id)).toEqual([]);
  });

  it("refuses an empty run, an unknown quiz and a finish before the start", () => {
    const { quiz } = seedQuiz(1);
    const [first] = listQuestions(quiz.id);
    const answer = { questionId: first.id, optionId: first.options[0].id, msSpent: 10 };

    expect(() => recordAttempt({ quizId: quiz.id, answers: [] }, TIMING)).toThrow(/no answers/);
    expect(() => recordAttempt({ quizId: 999, answers: [answer] }, TIMING)).toThrow(/Quiz not found/);
    expect(() =>
      recordAttempt(
        { quizId: quiz.id, answers: [answer] },
        { startedAt: TIMING.finishedAt, finishedAt: TIMING.startedAt },
      ),
    ).toThrow(/finished before it started/);

    expect(listAttempts(quiz.id)).toEqual([]);
  });
});
