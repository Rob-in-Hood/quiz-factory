/** Adaptation signal: a finished attempt recalculates the difficulty bias from the average accuracy. */
import {
  ADAPTATION,
  ADAPTATION_KEYS,
  ADAPTATION_REASONS,
  ADAPTATION_SCOPES,
  ADAPTATION_TRIGGERS,
} from "../consts";
import { readAttemptAccuracy, saveAdaptationEvent } from "../db/repo";
import { transaction } from "../db/sql";
import { writeAdaptationValue, type AdaptationChange } from "./state";

/** After a finished attempt: average accuracy below 40% sets the bias to −1, above 80% to +1, else 0. */
export function signalAttemptAccuracy(): AdaptationChange | null {
  return transaction(() => {
    const accuracy = readAttemptAccuracy();
    if (accuracy === null) return null;

    const change = writeAdaptationValue({
      scope: ADAPTATION_SCOPES.global,
      key: ADAPTATION_KEYS.difficultyBias,
      value: biasFor(accuracy.average),
    });
    if (change.before === change.after) return null;

    saveAdaptationEvent({
      createdAt: new Date().toISOString(),
      scope: change.scope,
      key: change.key,
      before: change.before,
      after: change.after,
      reason: ADAPTATION_REASONS.attemptAccuracy,
      trigger: ADAPTATION_TRIGGERS.player,
      payload: {
        attemptId: accuracy.latestId,
        accuracy: accuracy.average,
        attempts: accuracy.total,
      },
    });
    return change;
  });
}

function biasFor(average: number): number {
  if (average < ADAPTATION.lowAccuracy) return ADAPTATION.difficultyBiasMin;
  if (average > ADAPTATION.highAccuracy) return ADAPTATION.difficultyBiasMax;
  return ADAPTATION.difficultyBias;
}

