/** The reset button: every parameter returns to its initial value, and every move is logged. */
import { ADAPTATION_REASONS, ADAPTATION_TRIGGERS } from "../consts";
import { getDb } from "../db/client";
import { saveAdaptationEvent } from "../db/repo";
import { transaction } from "../db/sql";
import { ADAPTATION_PARAMS, readAdaptationValue, type AdaptationChange } from "./state";

/** Deletes the stored values and logs every parameter that moved back to its initial value. */
export function resetAdaptation(): AdaptationChange[] {
  const db = getDb();

  return transaction(() => {
    const moved: AdaptationChange[] = [];

    for (const spec of ADAPTATION_PARAMS) {
      const before = readAdaptationValue(spec.scope, spec.key);
      if (before !== spec.defaultValue) {
        moved.push({ scope: spec.scope, key: spec.key, before, after: spec.defaultValue });
      }
      db.prepare("DELETE FROM adaptation_state WHERE scope = ? AND key = ?").run(
        spec.scope,
        spec.key,
      );
    }

    const createdAt = new Date().toISOString();
    for (const change of moved) {
      saveAdaptationEvent({
        createdAt,
        scope: change.scope,
        key: change.key,
        before: change.before,
        after: change.after,
        reason: ADAPTATION_REASONS.manualReset,
        trigger: ADAPTATION_TRIGGERS.reset,
        payload: {},
      });
    }

    return moved;
  });
}
