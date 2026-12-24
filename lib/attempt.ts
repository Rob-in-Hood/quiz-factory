/**
 * Записывает завершённое прохождение как попытку. Правильность, баллы и целевая сложность
 * каждого ответа берутся из сохранённой викторины и параметров адаптации, поэтому браузер
 * сообщает только выбранный вариант и затраченное время.
 */
import { initialProgress, recordAnswer, targetDifficulty } from "./adapt/select";
import { readAdaptationParams } from "./adapt/state";
import { saveAttempt, type Attempt, type AttemptAnswerInput } from "./db/attempts";
import { getQuiz, listQuestions } from "./db/repo";
import { summarizeAttempt, type ScoredAnswer } from "./scoring";

/** Один ответ в том виде, в каком его присылает браузер: вопрос, выбранный вариант и затраченное время. */
export type AttemptAnswerPayload = {
  questionId: number;
  optionId: number;
  msSpent: number;
};

/** Завершённое прохождение в том виде, в каком его присылает браузер. */
export type AttemptPayload = {
  quizId: number;
  answers: readonly AttemptAnswerPayload[];
};

/** Когда игрок начал и закончил прохождение, как это замерил браузер. */
export type AttemptTiming = {
  startedAt: Date;
  finishedAt: Date;
};

/** Сохраняет прохождение как попытку; ответ, не относящийся к викторине, отклоняется. */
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

    // Цель идёт по тому же циклу игрока, что и на экране, поэтому браузер не может её поднять.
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
