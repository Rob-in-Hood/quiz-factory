"use server";

import { z } from "zod";
import { signalAttemptAccuracy } from "@/lib/adapt/signals";
import { recordAttempt } from "@/lib/attempt";
import { runAction } from "@/lib/errors";
import type { ActionResult } from "@/lib/types";

const answerRequest = z.object({
  questionId: z.number().int().positive(),
  optionId: z.number().int().positive(),
  msSpent: z.number().int().nonnegative(),
});

const attemptRequest = z
  .object({
    quizId: z.number().int().positive(),
    /** Миллисекунды эпохи для начала и конца прохождения по часам игрока. */
    startedAt: z.number().int().nonnegative(),
    finishedAt: z.number().int().nonnegative(),
    answers: z.array(answerRequest).min(1),
  })
  .refine((attempt) => attempt.finishedAt >= attempt.startedAt, {
    message: "Викторина завершилась раньше, чем началась",
  });

/** Записывает завершённое прохождение; сервер оценивает его по сохранённой викторине, а не по данным браузера. */
export async function finishAttemptAction(input: {
  quizId: number;
  startedAt: number;
  finishedAt: number;
  answers: { questionId: number; optionId: number; msSpent: number }[];
}): Promise<ActionResult<{ attemptId: number }>> {
  return runAction("record attempt", async () => {
    const { quizId, startedAt, finishedAt, answers } = attemptRequest.parse(input);
    const attempt = recordAttempt(
      { quizId, answers },
      { startedAt: new Date(startedAt), finishedAt: new Date(finishedAt) },
    );
    signalAttemptAccuracy();
    return { attemptId: attempt.id };
  });
}
