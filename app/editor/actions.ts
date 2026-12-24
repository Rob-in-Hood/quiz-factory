"use server";

import { z } from "zod";
import { QUIZ_READINESS, type QuizReadiness } from "@/lib/consts";
import { listQuestions, setQuizReadiness, updateQuestion } from "@/lib/db/repo";
import { QuizReadinessError, exactlyOneCorrect, validateQuiz } from "@/lib/editor";
import { runAction } from "@/lib/errors";
import type { ActionResult } from "@/lib/types";

const optionEdit = z.object({
  id: z.number().int().positive(),
  text: z.string().trim().min(1),
  isCorrect: z.boolean(),
});

const questionRequest = z.object({
  questionId: z.number().int().positive(),
  prompt: z.string().trim().min(1),
  options: z
    .array(optionEdit)
    .min(1)
    .refine(exactlyOneCorrect, { message: "Ровно один вариант должен быть верным" }),
});

const readinessRequest = z.object({
  quizId: z.number().int().positive(),
  readiness: z.enum([QUIZ_READINESS.draft, QUIZ_READINESS.ready]),
});

/** Сохраняет формулировку и ответы одного вопроса; экран обновляется, чтобы показать состояние edited. */
export async function saveQuestionAction(input: {
  questionId: number;
  prompt: string;
  options: { id: number; text: string; isCorrect: boolean }[];
}): Promise<ActionResult<{ changed: boolean }>> {
  return runAction("save question", async () => {
    const { questionId, ...edit } = questionRequest.parse(input);
    const saved = updateQuestion(questionId, edit);
    return { changed: saved.changed };
  });
}

/** Помечает викторину готовой, только если пройдены все проверки готовности; иначе действие отказывает. */
export async function setReadinessAction(input: {
  quizId: number;
  readiness: QuizReadiness;
}): Promise<ActionResult<{ readiness: QuizReadiness }>> {
  return runAction("set quiz readiness", async () => {
    const { quizId, readiness } = readinessRequest.parse(input);
    if (readiness === QUIZ_READINESS.ready) {
      const issues = validateQuiz(listQuestions(quizId));
      if (issues.length > 0) throw new QuizReadinessError(issues);
    }

    const quiz = setQuizReadiness(quizId, readiness);
    return { readiness: quiz.readiness };
  });
}
