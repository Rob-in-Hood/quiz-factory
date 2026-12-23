/**
 * Records a finished player run as an attempt. The correctness, the score and the target
 * difficulty of every answer come from the stored quiz and the adaptation parameters, so the
 * browser supplies only what it chose and how long it took.
 */
import { initialProgress, recordAnswer, targetDifficulty } from "./adapt/select";
import { readAdaptationParams } from "./adapt/state";
import { saveAttempt, type Attempt, type AttemptAnswerInput } from "./db/attempts";
import { getQuiz, listQuestions } from "./db/repo";
import { summarizeAttempt, type ScoredAnswer } from "./scoring";

/** One answer as the browser sends it: the question, the chosen option and the time spent. */
export type AttemptAnswerPayload = {
  questionId: number;
  optionId: number;
  msSpent: number;
};

/** The finished run as the browser sends it. */
export type AttemptPayload = {
  quizId: number;
  answers: readonly AttemptAnswerPayload[];
};

/** When the player started and finished the run, as the browser measured it. */
export type AttemptTiming = {
  startedAt: Date;
  finishedAt: Date;
};

/** Saves the run as an attempt; an answer that does not belong to the quiz is refused. */
export function recordAttempt(payload: AttemptPayload, timing: AttemptTiming): Attempt {
  const quiz = getQuiz(payload.quizId);
  if (!quiz) throw new Error(`Quiz not found: ${payload.quizId}`);
  if (payload.answers.length === 0) {
    throw new Error(`Attempt of quiz ${quiz.id} has no answers`);
  }
  if (timing.finishedAt.getTime() < timing.startedAt.getTime()) {
    throw new Error(`Attempt of quiz ${quiz.id} finished before it started`);
  }

  const questions = new Map(listQuestions(quiz.id).map((question) => [question.id, question]));
  const params = readAdaptationParams();
  let progress = initialProgress(params);
  const scored: ScoredAnswer[] = [];
  const answers: AttemptAnswerInput[] = [];

  for (const answer of payload.answers) {
    const question = questions.get(answer.questionId);
    if (question === undefined) {
      throw new Error(`Question ${answer.questionId} is not part of quiz ${quiz.id}`);
    }

    const option = question.options.find((candidate) => candidate.id === answer.optionId);
    if (option === undefined) {
      throw new Error(`Option ${answer.optionId} is not part of question ${question.id}`);
    }

    // The target follows the same player loop the screen runs, so a browser cannot raise it.
    const target = targetDifficulty(progress, params);
    const correct = option.isCorrect;
    scored.push({ questionDifficulty: question.difficulty, targetDifficulty: target, correct });
    progress = recordAnswer(progress, correct, params);
    answers.push({
      questionId: question.id,
      optionId: option.id,
      isCorrect: correct,
      difficultyAt: target,
      msSpent: answer.msSpent,
    });
  }

  const summary = summarizeAttempt(quiz.strategy, scored);

  return saveAttempt({
    quizId: quiz.id,
    startedAt: timing.startedAt.toISOString(),
    finishedAt: timing.finishedAt.toISOString(),
    score: summary.score,
    total: summary.total,
    accuracy: summary.accuracy,
    finalDifficulty: targetDifficulty(progress, params),
    answers,
  });
}
