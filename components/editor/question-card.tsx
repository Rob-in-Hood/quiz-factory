"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveQuestionAction } from "../../app/editor/actions";
import {
  QUESTION_STATES,
  QUIZ_VALIDATION_ISSUES,
  type QuestionState,
} from "../../lib/consts";
import type { EditorOption, EditorQuestion, QuizIssue } from "../../lib/editor";
import { useToast } from "../toast/toast-provider";
import { Panel } from "../ui/panel";
import { DIFFICULTY_LABELS, MECHANIC_LABELS } from "../ui/quiz-labels";

const STATE_LABELS: Record<QuestionState, string> = {
  [QUESTION_STATES.generated]: "сгенерирован",
  [QUESTION_STATES.edited]: "изменён",
};

type Props = {
  question: EditorQuestion;
  issues: readonly QuizIssue[];
};

/** One question of the quiz: the source quote stays fixed, wording and answers are editable. */
export function QuestionCard({ question, issues }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [prompt, setPrompt] = useState(question.prompt);
  const [options, setOptions] = useState<EditorOption[]>(question.options);
  const [pending, startTransition] = useTransition();

  async function save(): Promise<void> {
    const result = await saveQuestionAction({
      questionId: question.id,
      prompt,
      options: options.map((option) => ({
        id: option.id,
        text: option.text,
        isCorrect: option.isCorrect,
      })),
    });
    if (!result.ok) {
      toast.reportError(result.error, save);
      return;
    }

    if (!result.data.changed) {
      toast.info("Изменений нет", "Текст вопроса и ответы совпадают с сохранёнными.");
      return;
    }

    toast.success("Вопрос сохранён", "Статус вопроса — «изменён», викторина снова черновик.");
    router.refresh();
  }

  function run(): void {
    startTransition(() => save());
  }

  function updateText(optionId: number, text: string): void {
    setOptions((current) =>
      current.map((option) => (option.id === optionId ? { ...option, text } : option)),
    );
  }

  function markCorrect(optionId: number): void {
    setOptions((current) =>
      current.map((option) => ({ ...option, isCorrect: option.id === optionId })),
    );
  }

  const edited = question.state === QUESTION_STATES.edited;
  const unsourced = issues.some((issue) => issue.code === QUIZ_VALIDATION_ISSUES.unsourcedQuestion);
  const answerCount = issues.some((issue) => issue.code === QUIZ_VALIDATION_ISSUES.answerCount);

  return (
    <Panel as="article" className="flex flex-col gap-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="font-secondary text-xl leading-tight font-medium text-ink">
          Вопрос {question.position + 1}
        </h3>
        <span
          className={`rounded-ticket px-2 py-0.5 text-xs font-semibold ${
            edited ? "bg-accent-soft text-accent" : "bg-inset text-muted"
          }`}
        >
          {STATE_LABELS[question.state]}
        </span>
        <span className="text-xs leading-relaxed text-muted">
          {MECHANIC_LABELS[question.mechanic]} ·{" "}
          {DIFFICULTY_LABELS[question.difficulty] ?? "сложность не указана"}
        </span>
      </div>

      {question.media ? (
        <a
          href={question.media.filePageUrl}
          target="_blank"
          rel="noreferrer"
          className="relative block aspect-[4/3] w-full max-w-xs overflow-hidden rounded-ticket bg-inset"
        >
          <Image src={question.media.thumbUrl} alt="" fill unoptimized className="object-cover" />
        </a>
      ) : null}

      {question.quote ? (
        <blockquote className="border-l-2 border-line pl-3 text-sm leading-relaxed text-muted">
          {question.quote}
        </blockquote>
      ) : (
        <p className="text-sm leading-relaxed text-muted">Цитата-источник не сохранена.</p>
      )}

      {question.source ? (
        <p className="text-xs leading-relaxed text-muted">
          Источник:{" "}
          <a
            href={question.source.url}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2 transition-colors ease-snappy hover:text-accent"
          >
            {question.source.title}
          </a>
        </p>
      ) : (
        <p className="text-xs leading-relaxed text-accent">У вопроса нет источника.</p>
      )}

      {unsourced ? (
        <p className="text-sm leading-relaxed text-accent">
          Без источника вопрос не пройдёт проверку готовности.
        </p>
      ) : null}
      {answerCount ? (
        <p className="text-sm leading-relaxed text-accent">
          Нужен ровно один верный вариант ответа.
        </p>
      ) : null}

      <label className="mt-2 flex flex-col gap-3 text-xs font-medium uppercase tracking-wide text-muted">
        Текст вопроса
        <textarea
          rows={3}
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          className="rounded-ticket border border-line bg-surface px-3 py-2 text-sm leading-relaxed text-ink"
        />
      </label>

      <div className="mt-2 flex flex-col gap-3">
        <p
          id={`options-label-${question.id}`}
          className="text-xs font-medium uppercase tracking-wide text-muted"
        >
          Варианты ответа
        </p>
        <div
          role="group"
          aria-labelledby={`options-label-${question.id}`}
          className="flex flex-col gap-2"
        >
          {options.map((option, index) => (
            <div key={option.id} className="flex items-center gap-3">
              <input
                type="radio"
                name={`correct-option-${question.id}`}
                checked={option.isCorrect}
                onChange={() => markCorrect(option.id)}
                aria-label={`Верный ответ: вариант ${index + 1}`}
                className="shrink-0 accent-accent"
              />
              <input
                type="text"
                value={option.text}
                onChange={(event) => updateText(option.id, event.target.value)}
                aria-label={`Вариант ответа ${index + 1}`}
                className="w-full rounded-ticket border border-line bg-surface px-3 py-2 text-sm leading-snug text-ink"
              />
            </div>
          ))}
        </div>
      </div>

      <button
        type="button"
        disabled={pending}
        onClick={run}
        className="self-start rounded-ticket bg-accent px-4 py-2 text-sm font-semibold text-surface transition ease-snappy hover:bg-accent-strong disabled:opacity-60"
      >
        {pending ? "Сохраняем…" : "Сохранить вопрос"}
      </button>
    </Panel>
  );
}
