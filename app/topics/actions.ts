"use server";

import { z } from "zod";
import { runAction } from "@/lib/errors";
import { generateQuizSet } from "@/lib/generate/pipeline";
import type { ActionResult } from "@/lib/types";

const request = z.object({ topicId: z.number().int().positive() });

/** Builds the five quizzes of a topic; a failure comes back mapped for a toast, never thrown. */
export async function generateSetAction(input: {
  topicId: number;
}): Promise<ActionResult<{ setId: number }>> {
  return runAction("generate quiz set", async () => {
    const { topicId } = request.parse(input);
    const { set } = await generateQuizSet(topicId);
    return { setId: set.id };
  });
}
