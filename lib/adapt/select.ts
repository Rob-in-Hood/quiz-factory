/**
 * Цикл адаптации игрока: целевая сложность, обновление способности и следующий вопрос.
 * Без импортов Node: экран плеера выполняет его в браузере.
 */
import { ADAPTATION } from "../consts";

/** Параметры цикла игрока в том виде, в каком их хранит `adaptation_state`. */
export type AdaptationParams = {
  abilityStart: number;
  stepUp: number;
  stepDown: number;
  difficultyBias: number;
};

/** Начальные значения цикла игрока: экран показывает их, пока его параметры читаются. */
export const DEFAULT_ADAPTATION_PARAMS: AdaptationParams = {
  abilityStart: ADAPTATION.abilityStart,
  stepUp: ADAPTATION.stepUp,
  stepDown: ADAPTATION.stepDown,
  difficultyBias: ADAPTATION.difficultyBias,
};

/** Что попытка хранит между ответами: текущую способность и число верных ответов подряд. */
export type PlayerProgress = {
  ability: number;
  correctStreak: number;
};

/** Каждая попытка начинается со значения `ability_start` и серии из нуля. */
export function initialProgress(params: AdaptationParams): PlayerProgress {
  return { ability: clampLevel(params.abilityStart), correctStreak: 0 };
}

/**
 * Применяет один ответ: два верных ответа подряд поднимают способность на `step_up`, ошибка опускает
 * её на `step_down`; оба случая сбрасывают серию, поэтому способность не плывёт от одного ответа.
 */
export function recordAnswer(
  progress: PlayerProgress,
  correct: boolean,
  params: AdaptationParams,
): PlayerProgress {
  if (!correct) {
    return { ability: clampLevel(progress.ability + params.stepDown), correctStreak: 0 };
  }

  const correctStreak = progress.correctStreak + 1;
  if (correctStreak < ADAPTATION.correctStreakForStepUp) {
    return { ability: progress.ability, correctStreak };
  }

  return { ability: clampLevel(progress.ability + params.stepUp), correctStreak: 0 };
}

/** Сложность, на которую целится следующий вопрос: способность, сдвинутая смещением завершённых попыток. */
export function targetDifficulty(progress: PlayerProgress, params: AdaptationParams): number {
  return clampLevel(progress.ability + clampBias(params.difficultyBias));
}

/** Незаданный вопрос, ближайший к цели; при равном расстоянии сохраняется исходный порядок. */
export function pickNextQuestion<T extends { difficulty: number }>(
  remaining: readonly T[],
  target: number,
): T | null {
  let best: T | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const question of remaining) {
    const distance = Math.abs(question.difficulty - target);
    if (distance < bestDistance) {
      best = question;
      bestDistance = distance;
    }
  }

  return best;
}

function clampLevel(value: number): number {
  return Math.min(Math.max(value, ADAPTATION.levelMin), ADAPTATION.levelMax);
}

function clampBias(value: number): number {
  return Math.min(Math.max(value, ADAPTATION.difficultyBiasMin), ADAPTATION.difficultyBiasMax);
}
