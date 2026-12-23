/**
 * The player loop of adaptation: the target difficulty, the ability update and the next question.
 * No Node imports: the player screen runs this in the browser.
 */
import { ADAPTATION } from "../consts";

/** The player-loop parameters as `adaptation_state` stores them. */
export type AdaptationParams = {
  abilityStart: number;
  stepUp: number;
  stepDown: number;
  difficultyBias: number;
};

/** The initial values of the player loop: a screen shows them while its parameters are read. */
export const DEFAULT_ADAPTATION_PARAMS: AdaptationParams = {
  abilityStart: ADAPTATION.abilityStart,
  stepUp: ADAPTATION.stepUp,
  stepDown: ADAPTATION.stepDown,
  difficultyBias: ADAPTATION.difficultyBias,
};

/** What an attempt keeps between answers: the current ability and the correct answers in a row. */
export type PlayerProgress = {
  ability: number;
  correctStreak: number;
};

/** Every attempt starts at `ability_start` with no streak. */
export function initialProgress(params: AdaptationParams): PlayerProgress {
  return { ability: clampLevel(params.abilityStart), correctStreak: 0 };
}

/**
 * Applies one answer: two correct answers in a row raise the ability by `step_up`, a mistake lowers
 * it by `step_down`; both restart the streak, so the ability never drifts on a single answer.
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

/** The difficulty the next question aims at: the ability moved by the bias of finished attempts. */
export function targetDifficulty(progress: PlayerProgress, params: AdaptationParams): number {
  return clampLevel(progress.ability + clampBias(params.difficultyBias));
}

/** The unused question nearest to the target; equal distances keep the order they came in. */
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
