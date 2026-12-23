"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { generateSetAction } from "../../app/topics/actions";
import {
  QUIZ_GENERATION_STATES,
  QUIZ_SET_STATUSES,
  RUN_STAGES,
  type QuizSetStatus,
  type RunStage,
} from "../../lib/consts";
import { formatQuestionCount, formatRankingDate } from "../../lib/format";
import type { TopicQuiz, TopicQuizSet } from "../../lib/topic-quizzes";
import { useToast } from "../toast/toast-provider";
import { Panel } from "../ui/panel";
import { DIFFICULTY_LABELS, PROVIDER_LABELS, READINESS_LABELS } from "../ui/quiz-labels";
import { STAGE_LABELS } from "../ui/stage-labels";

/** Five rows stand for the five quizzes while the single run builds them. */
const PENDING_SLOTS = [0, 1, 2, 3, 4];

const SET_STATUS_LABELS: Record<QuizSetStatus, string> = {
  [QUIZ_SET_STATUSES.pending]: "идёт",
  [QUIZ_SET_STATUSES.ready]: "готов",
  [QUIZ_SET_STATUSES.failed]: "ошибка",
};

const SET_STATUS_CLASSES: Record<QuizSetStatus, string> = {
  [QUIZ_SET_STATUSES.pending]: "bg-inset text-muted",
  [QUIZ_SET_STATUSES.ready]: "bg-accent-soft text-accent",
  [QUIZ_SET_STATUSES.failed]: "bg-accent text-surface",
};

/** Why the run stopped, in words; the stage itself is printed next to the retry button. */
const STAGE_HINTS: Record<RunStage, string> = {
  [RUN_STAGES.sources]: "Не получилось прочитать материалы темы из Википедии.",
  [RUN_STAGES.facts]: "Не получилось собрать факты из статьи.",
  [RUN_STAGES.questions]: "Не получилось собрать вопросы одной из викторин: материала не хватило.",
  [RUN_STAGES.media]: "Вопрос сослался на файл, которого нет в галерее темы.",
};

type Props = {
  topicId: number;
  sets: readonly TopicQuizSet[];
};

/** The generate button, the wait for it and the sets it left: one run builds all five quizzes. */
export function QuizSetsPanel({ topicId, sets }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();

  // The retry in the toast calls the same run, so one failure path serves both buttons.
  async function generate(): Promise<void> {
    const result = await generateSetAction({ topicId });
    if (!result.ok) {
      toast.reportError(result.error, generate);
      return;
    }

    toast.success("Пять викторин готовы", "Новый набор появился в списке.");
    router.refresh();
  }

  function run(): void {
    startTransition(() => generate());
  }

  return (
    <Panel as="section" className="flex flex-col gap-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="font-secondary text-2xl leading-tight font-medium text-ink">Викторины</h2>
          <p className="max-w-xl text-sm leading-relaxed text-muted">
            Один запуск читает материалы темы, извлекает факты и собирает пять разных викторин.
          </p>
        </div>

        <button
          type="button"
          disabled={pending}
          onClick={run}
          className="rounded-ticket bg-accent px-4 py-2 text-sm font-semibold text-surface transition ease-snappy hover:bg-accent-strong disabled:opacity-60"
        >
          {pending ? "Генерируем…" : "Сгенерировать 5 викторин"}
        </button>
      </div>

      {pending ? (
        <PendingSet />
      ) : sets.length === 0 ? (
        <p className="text-sm leading-relaxed text-muted">
          Викторин пока нет. Нажмите «Сгенерировать 5 викторин» — набор появится здесь со статусами
          всех пяти.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {sets.map((entry, index) => (
            <QuizSetCard key={entry.id} entry={entry} newest={index === 0} onRetry={run} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function PendingSet() {
  return (
    <div aria-busy="true" className="flex flex-col gap-3">
      <p role="status" className="text-sm leading-relaxed text-muted">
        Собираем пять викторин: источники, факты и вопросы. Обычно это занимает несколько секунд.
      </p>
      <div aria-hidden="true" className="flex animate-pulse flex-col gap-2">
        {PENDING_SLOTS.map((slot) => (
          <div key={slot} className="h-11 rounded-ticket bg-inset" />
        ))}
      </div>
    </div>
  );
}

function QuizSetCard({
  entry,
  newest,
  onRetry,
}: {
  entry: TopicQuizSet;
  newest: boolean;
  onRetry: () => void;
}) {
  return (
    <li className="flex flex-col gap-3 py-5 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <p className="text-sm font-semibold text-ink">
          {newest ? "Последний набор" : "Набор"} от {formatRankingDate(entry.createdAt.slice(0, 10))}
        </p>
        <RowLeader />
        <span
          className={`rounded-ticket px-2 py-0.5 text-xs font-semibold ${SET_STATUS_CLASSES[entry.status]}`}
        >
          {SET_STATUS_LABELS[entry.status]}
        </span>
      </div>

      {entry.quizzes.length === 0 ? (
        <p className="text-sm leading-relaxed text-muted">
          {entry.status === QUIZ_SET_STATUSES.failed
            ? "Ни одна викторина не успела сохраниться."
            : "Викторины ещё собираются."}
        </p>
      ) : (
        <ul className="flex flex-col">
          {entry.quizzes.map((quiz) => (
            <QuizRow key={quiz.id} quiz={quiz} />
          ))}
        </ul>
      )}

      {entry.failedStage ? (
        <div className="flex flex-col gap-2 rounded-ticket border border-line border-l-4 border-l-accent p-4">
          <p className="text-sm font-semibold text-ink">Генерация остановилась</p>
          <p className="text-sm leading-relaxed text-muted">{STAGE_HINTS[entry.failedStage]}</p>
          <p className="text-xs uppercase tracking-wide text-muted">
            Этап: {STAGE_LABELS[entry.failedStage]}
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={onRetry}
              className="rounded-ticket border border-line px-4 py-2 text-sm font-semibold text-ink transition ease-snappy hover:border-accent"
            >
              Повторить
            </button>
          </div>
        </div>
      ) : null}
    </li>
  );
}

function QuizRow({ quiz }: { quiz: TopicQuiz }) {
  const edited = quiz.generationState === QUIZ_GENERATION_STATES.edited;

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 first:pt-0 last:pb-0">
      <Link
        href={`/editor/${quiz.id}`}
        className="text-sm font-semibold text-ink underline-offset-4 transition-colors ease-snappy hover:text-accent hover:underline"
      >
        {quiz.title}
      </Link>
      <RowLeader />
      <span className="text-xs leading-relaxed text-muted">
        {DIFFICULTY_LABELS[quiz.difficulty] ?? "сложность не указана"} ·{" "}
        {formatQuestionCount(quiz.questionCount)} · {PROVIDER_LABELS[quiz.provider]} ·{" "}
        {READINESS_LABELS[quiz.readiness]}
        {edited ? " · изменён" : ""}
      </span>
      <Link
        href={`/play/${quiz.id}`}
        className="rounded-ticket bg-accent px-4 py-2 text-sm font-semibold text-surface transition ease-snappy hover:bg-accent-strong"
      >
        Играть →
      </Link>
    </li>
  );
}

/** Dot leader; the gradient sets the dot step and the shift centres it on the lowercase letters. */
function RowLeader() {
  return (
    <span
      aria-hidden="true"
      className="hidden h-0.5 min-w-6 flex-1 translate-y-[1.25px] self-center bg-[repeating-linear-gradient(to_right,var(--color-muted)_0_2px,transparent_2px_8px)] opacity-60 sm:block"
    />
  );
}
