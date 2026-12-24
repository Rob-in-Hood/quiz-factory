"use server";

import { resetAdaptation } from "@/lib/adapt/reset";
import type { AdaptationChange } from "@/lib/adapt/state";
import { runAction } from "@/lib/errors";
import type { ActionResult } from "@/lib/types";

/** Возвращает каждый параметр адаптации к начальному значению; сдвинутые параметры попадают в журнал. */
export async function resetAdaptationAction(): Promise<
  ActionResult<{ changes: AdaptationChange[] }>
> {
  return runAction("reset adaptation", async () => ({ changes: resetAdaptation() }));
}
