/**
 * The effect of the current parameters in words: the target difficulty a new attempt starts at.
 * No Node imports: the adaptation screen reads this.
 */
import { initialProgress, targetDifficulty, type AdaptationParams } from "./select";

/** How the target difficulty compares with the ability every attempt starts from. */
export const EFFECT_DIRECTIONS = {
  lowered: "lowered",
  raised: "raised",
  same: "same",
} as const;

export type EffectDirection = (typeof EFFECT_DIRECTIONS)[keyof typeof EFFECT_DIRECTIONS];

export type TargetEffect = {
  /** The difficulty the first question of an attempt aims at. */
  target: number;
  /** `ability_start`: the value the target starts from. */
  start: number;
  direction: EffectDirection;
};

/** `ability_start` moved by `difficulty_bias` and kept on the 1..3 scale. */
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
