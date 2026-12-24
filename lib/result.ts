/**
 * Результат завершённого прохождения: оценка по стратегии викторины и разбор каждого ответа.
 * Без импортов Node: экран результата строит его в браузере из сохранённого прохождения.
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

/** Один отвеченный вопрос в том виде, в каком его разбирает экран результата. */
export type ResultAnswer = {
  question: PlayerQuestion;
  /** Вариант, который выбрал игрок; null, если сохранённого id варианта нет в вопросе. */
  chosenText: string | null;
  /** Вариант, который подтверждает ответ; null, если в вопросе нет единственного верного варианта. */
  correctText: string | null;
  isCorrect: boolean;
  points: number;
};

export type QuizResult = {
  summary: AttemptSummary;
  /** Ответы в порядке, в котором их дали. */
  answers: ResultAnswer[];
};

/**
 * Оценивает прохождение и строит разбор в порядке, в котором задавались вопросы.
 * Ответ на вопрос, которого больше нет в викторине, не попадает ни в оценку, ни в разбор.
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
