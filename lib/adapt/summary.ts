/**
 * Эффект текущих параметров словами: целевая сложность, с которой начинается новая попытка.
 * Без импортов Node: его читает экран адаптации.
 */
import { initialProgress, targetDifficulty, type AdaptationParams } from "./select";

/** Как целевая сложность соотносится со способностью, с которой начинается каждая попытка. */
export const EFFECT_DIRECTIONS = {
  lowered: "lowered",
  raised: "raised",
  same: "same",
} as const;

export type EffectDirection = (typeof EFFECT_DIRECTIONS)[keyof typeof EFFECT_DIRECTIONS];

export type TargetEffect = {
  /** Сложность, на которую целится первый вопрос попытки. */
  target: number;
  /** `ability_start`: значение, от которого отсчитывается цель. */
  start: number;
  direction: EffectDirection;
};

/** `ability_start`, сдвинутый на `difficulty_bias` и удержанный на шкале 1..3. */
export function targetEffect(params: AdaptationParams): TargetEffect {
  const first = initialProgress(params);
  const target = targetDifficulty(first, params);

  return { target, start: first.ability, direction: directionOf(target, first.ability) };
}

function directionOf(target: number, start: number): EffectDirection {
  if (target < start) return EFFECT_DIRECTIONS.lowered;
  if (target > start) return EFFECT_DIRECTIONS.raised;
  return EFFECT_DIRECTIONS.same;
}
