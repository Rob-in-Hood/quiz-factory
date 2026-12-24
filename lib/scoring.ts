/** Баллы одного ответа и всей попытки. Без импортов Node: плеер тоже их форматирует. */
import { QUIZ_STRATEGIES, SCORING, type QuizStrategy } from "./consts";

/** Полбалла за ответ выше целевой сложности платит только смешанная викторина. */
export function paysDifficultyBonus(strategy: QuizStrategy): boolean {
  return strategy === QUIZ_STRATEGIES.mixed;
}

/** Заданный вопрос с точки зрения начисления: его собственная сложность и цель, на которой его задали. */
export type ScoredQuestion = {
  questionDifficulty: number;
  targetDifficulty: number;
};

export type ScoredAnswer = ScoredQuestion & { correct: boolean };

/** Баллы одного ответа: один за верный ответ плюс полбалла, если сложность вопроса выше целевой. */
export function scoreAnswer(strategy: QuizStrategy, answer: ScoredAnswer): number {
  if (!answer.correct) return 0;

  const bonus =
    paysDifficultyBonus(strategy) && answer.questionDifficulty > answer.targetDifficulty
      ? SCORING.aboveDifficultyBonus
      : 0;
  return SCORING.basePoints + bonus;
}

/** Максимум, который мог принести заданный вопрос: его баллы при той цели, на которой его задали. */
export function maxAnswerPoints(strategy: QuizStrategy, question: ScoredQuestion): number {
  return scoreAnswer(strategy, { ...question, correct: true });
}

export type AttemptSummary = {
  score: number;
  /** Максимум, который могли принести заданные вопросы. */
  total: number;
  /** Доля верных ответов, 0..1: цикл игрока читает её после попытки. */
  accuracy: number;
  /** `score / total` в целых процентах. */
  percent: number;
};

/** Доля набранного от максимума, округлённая до целого процента; если вопросов не было — ноль. */
export function scorePercent(score: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((score / total) * SCORING.percentScale);
}

/** Подводит итог завершённой попытки: набранные баллы, максимум, точность и процент от максимума. */
export function summarizeAttempt(
  strategy: QuizStrategy,
  answers: readonly ScoredAnswer[],
): AttemptSummary {
  let score = 0;
  let total = 0;
  let correct = 0;

  for (const answer of answers) {
    score += scoreAnswer(strategy, answer);
    total += maxAnswerPoints(strategy, answer);
    if (answer.correct) correct += 1;
  }

  return {
    score,
    total,
    accuracy: answers.length === 0 ? 0 : correct / answers.length,
    percent: scorePercent(score, total),
  };
}
