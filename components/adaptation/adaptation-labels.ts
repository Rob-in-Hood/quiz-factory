import { EFFECT_DIRECTIONS, type EffectDirection, type TargetEffect } from "../../lib/adapt/summary";
import {
  ADAPTATION_KEYS,
  ADAPTATION_REASONS,
  ADAPTATION_TRIGGERS,
  type AdaptationReason,
  type AdaptationTrigger,
} from "../../lib/consts";
import type { AdaptationEvent } from "../../lib/db/adaptation-events";
import { formatPoints } from "../../lib/format";

type AdaptationKey = (typeof ADAPTATION_KEYS)[keyof typeof ADAPTATION_KEYS];

/** Parameter names as the adaptation screen prints them; the database keeps the keys. */
export const PARAM_LABELS: Record<AdaptationKey, string> = {
  [ADAPTATION_KEYS.abilityStart]: "Стартовая способность",
  [ADAPTATION_KEYS.stepUp]: "Шаг вверх",
  [ADAPTATION_KEYS.stepDown]: "Шаг вниз",
  [ADAPTATION_KEYS.difficultyBias]: "Смещение сложности",
};

export const TRIGGER_LABELS: Record<AdaptationTrigger, string> = {
  [ADAPTATION_TRIGGERS.player]: "игрок",
  [ADAPTATION_TRIGGERS.reset]: "сброс",
};

export const REASON_LABELS: Record<AdaptationReason, string> = {
  [ADAPTATION_REASONS.attemptAccuracy]: "средняя точность попыток",
  [ADAPTATION_REASONS.manualReset]: "ручной сброс",
};

const EFFECT_PHRASES: Record<EffectDirection, (target: string) => string> = {
  [EFFECT_DIRECTIONS.lowered]: (target) => `Целевая сложность снижена до ${target}`,
  [EFFECT_DIRECTIONS.raised]: (target) => `Целевая сложность повышена до ${target}`,
  [EFFECT_DIRECTIONS.same]: (target) => `Целевая сложность совпадает со стартом: ${target}`,
};

/** The effect of the bias in words: the target of a new attempt against the ability start. */
export function effectText(effect: TargetEffect): string {
  return EFFECT_PHRASES[effect.direction](formatPoints(effect.target));
}

/** A log row stores the key as text; an unknown one stays as it came. */
export function paramLabel(key: string): string {
  return (
    Object.entries(PARAM_LABELS).find(([name]) => name === key)?.[1] ?? key
  );
}

/** What the payload names about the attempt that moved the parameter. */
export function eventDetails(event: AdaptationEvent): string {
  const parts: string[] = [];
  const { attemptId, accuracy, attempts } = event.payload;

  if (typeof attemptId === "number") parts.push(`попытка №${attemptId}`);
  if (typeof accuracy === "number") parts.push(`средняя точность ${Math.round(accuracy * 100)}%`);
  if (typeof attempts === "number") parts.push(`всего попыток: ${attempts}`);
  return parts.join(" · ");
}
