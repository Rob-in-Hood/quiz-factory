"use server";

import { z } from "zod";
import { runAction } from "@/lib/errors";
import { generateQuizSet } from "@/lib/generate/pipeline";
import type { ActionResult } from "@/lib/types";

const request = z.object({ topicId: z.number().int().positive() });

/** Собирает пять викторин темы; сбой возвращается преобразованным для всплывающего сообщения, а не бросается. */
export async function generateSetAction(input: {
  topicId: number;
}): Promise<ActionResult<{ setId: number }>> {
  return runAction("generate quiz set", async () => {
    const { topicId } = request.parse(input);
    const { set } = await generateQuizSet(topicId);
    return { setId: set.id };
  });
}
