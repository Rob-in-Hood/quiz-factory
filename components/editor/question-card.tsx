"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { saveQuestionAction } from "../../app/editor/actions";
import {
  QUESTION_MECHANICS,
  QUESTION_STATES,
  QUIZ_VALIDATION_ISSUES,
  type QuestionState,
} from "../../lib/consts";
import type { EditorOption, EditorQuestion, QuizIssue } from "../../lib/editor";
import { useToast } from "../toast/toast-provider";
import { Panel } from "../ui/panel";
import { DIFFICULTY_LABELS, MECHANIC_LABELS } from "../ui/quiz-labels";
import { Skeleton } from "../ui/skeleton";

const STATE_LABELS: Record<QuestionState, string> = {
  [QUESTION_STATES.generated]: "сгенерирован",
  [QUESTION_STATES.edited]: "изменён",
};

/** Образец текста, который держит строки карточки, пока вопрос в пути. */
const SAMPLE = {
  position: 0,
  mechanic: QUESTION_MECHANICS.multipleChoice,
  difficulty: 1,
  state: QUESTION_STATES.generated,
  quote:
    "Зимнее солнцестояние — момент, когда Солнце проходит для Северного полушария через самую южную точку эклиптики.",
  source: "Зимнее солнцестояние",
};

/** Четыре строки ответов стоят вместо данных, пока вопрос читается: карточка всегда правит четыре варианта. */
const SAMPLE_OPTIONS: EditorOption[] = [
  { id: -1, text: "Зимнее солнцестояние", isCorrect: true },
  { id: -2, text: "Летнее солнцестояние", isCorrect: false },
  { id: -3, text: "День весеннего равноденствия", isCorrect: false },
  { id: -4, text: "День осеннего равноденствия", isCorrect: false },
];

type Props = {
  question?: EditorQuestion;
  issues: readonly QuizIssue[];
  loading?: boolean;
};

/** Один вопрос викторины: цитата из источника неизменна, формулировка и ответы правятся. */
export function QuestionCard({ question, issues, loading = false }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [prompt, setPrompt] = useState(question?.prompt ?? "");
  const [options, setOptions] = useState<EditorOption[]>(question?.options ?? SAMPLE_OPTIONS);
  const [pending, startTransition] = useTransition();
  const questionId = question?.id ?? SAMPLE.position;

  async function save(): Promise<void> {
    const result = await saveQuestionAction({
      questionId,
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

  const position = question?.position ?? SAMPLE.position;
  const state = question?.state ?? SAMPLE.state;
  const mechanic = question?.mechanic ?? SAMPLE.mechanic;
  const difficulty = question?.difficulty ?? SAMPLE.difficulty;
  const media = question?.media ?? null;
  const source = question?.source ?? null;
  const quote = question?.quote ?? null;

  const edited = state === QUESTION_STATES.edited;
  const unsourced = issues.some((issue) => issue.code === QUIZ_VALIDATION_ISSUES.unsourcedQuestion);
  const answerCount = issues.some((issue) => issue.code === QUIZ_VALIDATION_ISSUES.answerCount);

  let sourceLine: ReactNode;
  if (source) {
    sourceLine = (
      <p className="text-xs leading-relaxed text-muted">
        Источник:{" "}
        <a
          href={source.url}
          target="_blank"
          rel="noreferrer"
          className="underline underline-offset-2 transition-colors ease-snappy hover:text-accent"
        >
          {source.title}
        </a>
      </p>
    );
  } else {
    sourceLine = <p className="text-xs leading-relaxed text-accent">У вопроса нет источника.</p>;
  }

  return (
    <Panel as="article" className="flex flex-col gap-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <Skeleton loading={loading} placeholder="Вопрос 1">
          <h3 className="font-secondary text-xl leading-tight font-medium text-ink">
            Вопрос {position + 1}
          </h3>
        </Skeleton>
        <Skeleton loading={loading} shape="control" placeholder="сгенерирован">
          <span
            className={`rounded-ticket px-2 py-0.5 text-xs font-semibold ${
              edited ? "bg-accent-soft text-accent" : "bg-inset text-muted"
            }`}
          >
            {STATE_LABELS[state]}
          </span>
        </Skeleton>
        <Skeleton loading={loading} placeholder="верно или миф · лёгкая">
          <span className="text-xs leading-relaxed text-muted">
            {MECHANIC_LABELS[mechanic]} ·{" "}
            {DIFFICULTY_LABELS[difficulty] ?? "сложность не указана"}
          </span>
        </Skeleton>
      </div>

      {media ? (
        <a
          href={media.filePageUrl}
          target="_blank"
          rel="noreferrer"
          className="relative block aspect-[4/3] w-full max-w-xs overflow-hidden rounded-ticket bg-inset"
        >
          <Image src={media.thumbUrl} alt="" fill unoptimized className="object-cover" />
        </a>
      ) : null}

      <Skeleton loading={loading} placeholder={SAMPLE.quote}>
        {quote ? (
          <blockquote className="border-l-2 border-line pl-3 text-sm leading-relaxed text-muted">
            {quote}
          </blockquote>
        ) : (
          <p className="text-sm leading-relaxed text-muted">Цитата-источник не сохранена.</p>
        )}
      </Skeleton>

      <Skeleton loading={loading} placeholder={`Источник: ${SAMPLE.source}`}>
        {sourceLine}
      </Skeleton>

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
        <Skeleton loading={loading} shape="control">
          <textarea
            rows={3}
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            className="rounded-ticket border border-line bg-surface px-3 py-2 text-sm leading-relaxed text-ink"
          />
        </Skeleton>
      </label>

      <div className="mt-2 flex flex-col gap-3">
        <p
          id={`options-label-${questionId}`}
          className="text-xs font-medium uppercase tracking-wide text-muted"
        >
          Варианты ответа
        </p>
        <div
          role="group"
          aria-labelledby={`options-label-${questionId}`}
          className="flex flex-col gap-2"
        >
          {options.map((option, index) => (
            <Skeleton key={option.id} loading={loading} shape="control">
              <div className="flex items-center gap-3">
                <input
                  type="radio"
                  name={`correct-option-${questionId}`}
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
            </Skeleton>
          ))}
        </div>
      </div>

      <Skeleton loading={loading} shape="control" className="self-start">
        <button
          type="button"
          disabled={pending}
          onClick={run}
          className="self-start rounded-ticket bg-accent px-4 py-2 text-sm font-semibold text-surface transition ease-snappy hover:bg-accent-strong disabled:opacity-60"
        >
          {pending ? "Сохраняем…" : "Сохранить вопрос"}
        </button>
      </Skeleton>
    </Panel>
  );
}
