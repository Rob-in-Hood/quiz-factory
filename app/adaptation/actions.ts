"use server";

import { resetAdaptation } from "@/lib/adapt/reset";
import type { AdaptationChange } from "@/lib/adapt/state";
import { runAction } from "@/lib/errors";
import type { ActionResult } from "@/lib/types";

/** Restores every adaptation parameter to its initial value; moved parameters go to the log. */
export async function resetAdaptationAction(): Promise<
  ActionResult<{ changes: AdaptationChange[] }>
> {
  return runAction("reset adaptation", async () => ({ changes: resetAdaptation() }));
}
