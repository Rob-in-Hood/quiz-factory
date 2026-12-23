/** Points of one answer and of a whole attempt. No Node imports: the player formats them too. */
import { QUIZ_STRATEGIES, SCORING, type QuizStrategy } from "./consts";

/** Only the mixed quiz pays a half-point for an answer above the target difficulty. */
export function paysDifficultyBonus(strategy: QuizStrategy): boolean {
  return strategy === QUIZ_STRATEGIES.mixed;
}

/** One asked question as scoring sees it: its own difficulty and the target it was asked at. */
export type ScoredQuestion = {
  questionDifficulty: number;
  targetDifficulty: number;
};

export type ScoredAnswer = ScoredQuestion & { correct: boolean };

/** Points one answer earns: one for a correct answer, plus the half-point above the target difficulty. */
export function scoreAnswer(strategy: QuizStrategy, answer: ScoredAnswer): number {
  if (!answer.correct) return 0;

  const bonus =
    paysDifficultyBonus(strategy) && answer.questionDifficulty > answer.targetDifficulty
      ? SCORING.aboveDifficultyBonus
      : 0;
  return SCORING.basePoints + bonus;
}

/** The most one asked question could have earned: its own points at the target it was asked at. */
export function maxAnswerPoints(strategy: QuizStrategy, question: ScoredQuestion): number {
  return scoreAnswer(strategy, { ...question, correct: true });
}

export type AttemptSummary = {
  score: number;
  /** The most the asked questions could earn. */
  total: number;
  /** Share of correct answers, 0..1: the player loop reads it after an attempt. */
  accuracy: number;
  /** `score / total` as a whole percent. */
  percent: number;
};

/** The share of the maximum earned, rounded to a whole percent; nothing asked is zero. */
export function scorePercent(score: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((score / total) * SCORING.percentScale);
}

/** Sums a finished attempt: points earned, the maximum, accuracy and the percent of it. */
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
