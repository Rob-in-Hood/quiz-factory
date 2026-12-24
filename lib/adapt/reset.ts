/** Кнопка сброса: каждый параметр возвращается к начальному значению, а каждый сдвиг пишется в журнал. */
import { ADAPTATION_REASONS, ADAPTATION_TRIGGERS } from "../consts";
import { getDb } from "../db/client";
import { saveAdaptationEvent } from "../db/repo";
import { transaction } from "../db/sql";
import { ADAPTATION_PARAMS, readAdaptationValue, type AdaptationChange } from "./state";

/** Удаляет сохранённые значения и пишет в журнал каждый параметр, вернувшийся к начальному значению. */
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
