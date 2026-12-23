/**
 * The result of a finished run: the score by the quiz strategy and the review of every answer.
 * No Node imports: the result screen builds it in the browser from the run it stored.
 */
import type { QuizStrategy } from "./consts";
import type { PlayerQuestion } from "./player";
import type { PlayerRun } from "./player-run";
import {
  scoreAnswer,
  summarizeAttempt,
  type AttemptSummary,
  type ScoredAnswer,
} from "./scoring";

/** One answered question as the result screen reviews it. */
export type ResultAnswer = {
  question: PlayerQuestion;
  /** The option the player chose; null when the stored option id is not in the question. */
  chosenText: string | null;
  /** The option that proves the answer; null when the question has no single correct option. */
  correctText: string | null;
  isCorrect: boolean;
  points: number;
};

export type QuizResult = {
  summary: AttemptSummary;
  /** Answers in the order they were given. */
  answers: ResultAnswer[];
};

/**
 * Scores the run and builds the review in the order the questions were asked.
 * An answer to a question that is no longer part of the quiz is left out of both.
 */
export function buildQuizResult(
  strategy: QuizStrategy,
  questions: readonly PlayerQuestion[],
  run: PlayerRun,
): QuizResult {
  const byId = new Map(questions.map((question) => [question.id, question]));
  const answers: ResultAnswer[] = [];
  const scored: ScoredAnswer[] = [];

  for (const record of run.answers) {
    const question = byId.get(record.questionId);
    if (question === undefined) continue;

    const chosen = question.options.find((option) => option.id === record.optionId) ?? null;
    const correct = question.options.find((option) => option.isCorrect) ?? null;
    const given: ScoredAnswer = {
      questionDifficulty: question.difficulty,
      targetDifficulty: record.targetDifficulty,
      correct: chosen?.isCorrect === true,
    };

    scored.push(given);
    answers.push({
      question,
      chosenText: chosen?.text ?? null,
      correctText: correct?.text ?? null,
      isCorrect: given.correct,
      points: scoreAnswer(strategy, given),
    });
  }

  return { summary: summarizeAttempt(strategy, scored), answers };
}
