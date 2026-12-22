"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { setReadinessAction } from "../../app/editor/actions";
import { generateSetAction } from "../../app/topics/actions";
import {
  QUIZ_READINESS,
  QUIZ_READINESS_RULES,
  QUIZ_VALIDATION_ISSUES,
  type QuizReadiness,
} from "../../lib/consts";
import type { QuizIssue } from "../../lib/editor";
import { useToast } from "../toast/toast-provider";
import { Panel } from "../ui/panel";
import { READINESS_LABELS } from "../ui/quiz-labels";

type Props = {
  quizId: number;
  topicId: number;
  readiness: QuizReadiness;
  issues: readonly QuizIssue[];
};

/** Readiness checks, the ready mark and the regenerate button: the actions of the editor screen. */
export function EditorControls({ quizId, topicId, readiness, issues }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [savingReadiness, startReadiness] = useTransition();
  const [regenerating, startRegenerate] = useTransition();

  const fewQuestions = issues.some((issue) => issue.code === QUIZ_VALIDATION_ISSUES.fewQuestions);
  const unsourced = issues.some((issue) => issue.code === QUIZ_VALIDATION_ISSUES.unsourcedQuestion);
  const answerCount = issues.some((issue) => issue.code === QUIZ_VALIDATION_ISSUES.answerCount);
  const checks = [
    { label: `Не меньше ${QUIZ_READINESS_RULES.minQuestions} вопросов`, done: !fewQuestions },
    { label: "У каждого вопроса есть источник", done: !unsourced },
    { label: "У каждого вопроса ровно один верный ответ", done: !answerCount },
  ];
  const ready = readiness === QUIZ_READINESS.ready;
  const next = ready ? QUIZ_READINESS.draft : QUIZ_READINESS.ready;
  const readinessActionLabel = ready ? "Вернуть в черновик" : "Отметить готовой к публикации";

  async function changeReadiness(value: QuizReadiness): Promise<void> {
    const result = await setReadinessAction({ quizId, readiness: value });
    if (!result.ok) {
      toast.reportError(result.error, () => changeReadiness(value));
      return;
    }

    toast.success(
      value === QUIZ_READINESS.ready
        ? "Викторина готова к публикации"
        : "Викторина возвращена в черновик",
    );
    router.refresh();
  }

  async function regenerate(): Promise<void> {
    const result = await generateSetAction({ topicId });
    if (!result.ok) {
      toast.reportError(result.error, regenerate);
      return;
    }

    toast.success("Пять викторин готовы", "Новый набор появился на странице темы.");
    router.push(`/topics/${topicId}`);
  }

  function runReadiness(): void {
    startReadiness(() => changeReadiness(next));
  }

  function runRegenerate(): void {
    startRegenerate(() => regenerate());
  }

  return (
    <Panel as="section" className="flex flex-col gap-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-secondary text-2xl leading-tight font-medium text-ink">
            Готовность к публикации
          </h2>
          <p className="max-w-xl text-sm leading-relaxed text-muted">
            Статус: {READINESS_LABELS[readiness]}. Отметить викторину готовой можно только после
            всех проверок.
          </p>
        </div>

        <button
          type="button"
          disabled={savingReadiness}
          onClick={runReadiness}
          className="rounded-ticket bg-accent px-4 py-2 text-sm font-semibold text-surface transition ease-snappy hover:opacity-90 disabled:opacity-60"
        >
          {savingReadiness ? "Сохраняем…" : readinessActionLabel}
        </button>
      </div>

      <ul className="flex flex-col gap-2">
        {checks.map((check) => (
          <li key={check.label} className="flex items-start gap-2 text-sm leading-relaxed">
            <span
              aria-hidden="true"
              className={check.done ? "text-muted" : "font-semibold text-accent"}
            >
              {check.done ? "✓" : "!"}
            </span>
            <span className={check.done ? "text-muted" : "text-ink"}>{check.label}</span>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="max-w-xl text-sm leading-relaxed text-muted">
          Перегенерация создаст новый набор из пяти викторин для темы. Эта викторина останется в
          прежнем наборе.
        </p>
        <button
          type="button"
          disabled={regenerating}
          onClick={runRegenerate}
          className="rounded-ticket border border-line px-4 py-2 text-sm font-semibold text-ink transition ease-snappy hover:border-accent disabled:opacity-60"
        >
          {regenerating ? "Генерируем…" : "Перегенерировать набор"}
        </button>
      </div>
    </Panel>
  );
}
