"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { generateSetAction } from "../../app/topics/actions";
import {
  QUIZ_GENERATION_STATES,
  QUIZ_READINESS,
  QUIZ_SET_STATUSES,
  RUN_STAGES,
  type QuizReadiness,
  type QuizSetStatus,
  type RunStage,
} from "../../lib/consts";
import { formatQuestionCount, formatRankingDate } from "../../lib/format";
import type { TopicQuiz, TopicQuizSet } from "../../lib/topic-quizzes";
import { useToast } from "../toast/toast-provider";
import { PencilIcon } from "../ui/icons";
import { Panel } from "../ui/panel";
import { DIFFICULTY_LABELS, PROVIDER_LABELS, READINESS_LABELS } from "../ui/quiz-labels";
import { Skeleton } from "../ui/skeleton";
import { STAGE_LABELS } from "../ui/stage-labels";

/** Пять строк изображают пять викторин, пока их собирает один запуск. */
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

const READINESS_CLASSES: Record<QuizReadiness, string> = {
  [QUIZ_READINESS.draft]: "bg-inset text-muted",
  [QUIZ_READINESS.ready]: "bg-accent-soft text-accent",
};

/** Почему остановился запуск, словами; сам этап печатается рядом с кнопкой повтора. */
const STAGE_HINTS: Record<RunStage, string> = {
  [RUN_STAGES.sources]: "Не получилось прочитать материалы темы из Википедии.",
  [RUN_STAGES.facts]: "Не получилось собрать факты из статьи.",
  [RUN_STAGES.questions]: "Не получилось собрать вопросы одной из викторин: материала не хватило.",
  [RUN_STAGES.media]: "Вопрос сослался на файл, которого нет в галерее темы.",
};

const EDIT_LINK =
  "inline-flex items-center justify-center gap-1.5 rounded-ticket border border-line px-1 py-2 text-sm font-semibold whitespace-nowrap text-ink transition ease-snappy hover:border-accent sm:w-40 sm:px-3";
const PLAY_LINK =
  "rounded-ticket border border-transparent bg-accent px-3 py-2 text-center text-sm font-semibold whitespace-nowrap text-surface transition ease-snappy hover:bg-accent-strong sm:w-40";

type Props = {
  topicId: number;
  sets: readonly TopicQuizSet[];
};

/** Кнопка генерации, ожидание и оставленные ею наборы: один запуск собирает все пять викторин. */
export function QuizSetsPanel({ topicId, sets }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();

  // Повтор во всплывающем сообщении запускает тот же прогон, поэтому один путь сбоя служит обеим кнопкам.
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
        <div aria-busy="true" className="flex flex-col gap-3">
          <p role="status" className="text-sm leading-relaxed text-muted">
            Собираем пять викторин: источники, факты и вопросы. Обычно это занимает несколько секунд.
          </p>
          <ul className="flex flex-col divide-y divide-line">
            {PENDING_SLOTS.map((slot) => (
              <QuizRow key={slot} loading />
            ))}
          </ul>
        </div>
      ) : sets.length === 0 ? (
        <p className="text-sm leading-relaxed text-muted">
          Викторин пока нет. Нажмите «Сгенерировать 5 викторин» — набор появится здесь со статусами
          всех пяти.
        </p>
      ) : (
        <ul className="flex flex-col">
          {sets.map((entry, index) => (
            <QuizSetCard key={entry.id} entry={entry} newest={index === 0} onRetry={run} />
          ))}
        </ul>
      )}
    </Panel>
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
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="text-sm font-semibold text-ink">
          {newest ? "Последний набор" : "Набор"} от {formatRankingDate(entry.createdAt.slice(0, 10))}
        </p>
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
        <ul className="flex flex-col divide-y divide-line">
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

function QuizRow({ quiz, loading = false }: { quiz?: TopicQuiz; loading?: boolean }) {
  const readiness = quiz?.readiness ?? QUIZ_READINESS.draft;
  const edited = quiz?.generationState === QUIZ_GENERATION_STATES.edited;
  const title = quiz?.title ?? "";

  let meta = "";
  if (quiz) {
    meta = `${DIFFICULTY_LABELS[quiz.difficulty] ?? "сложность не указана"} · ${formatQuestionCount(quiz.questionCount)} · ${PROVIDER_LABELS[quiz.provider]}`;
  }

  return (
    <li className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:gap-4">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Skeleton loading={loading} placeholder="Что это за тема?">
            <p className="text-sm font-semibold text-ink">{title}</p>
          </Skeleton>
          <Skeleton loading={loading} shape="control" placeholder="черновик">
            <span
              className={`rounded-ticket px-2 py-0.5 text-xs font-semibold ${READINESS_CLASSES[readiness]}`}
            >
              {READINESS_LABELS[readiness]}
            </span>
          </Skeleton>
          {edited ? (
            <span className="rounded-ticket bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent">
              изменён
            </span>
          ) : null}
        </div>
        <Skeleton loading={loading} placeholder="Лёгкая · 5 вопросов · правила">
          <p className="text-xs leading-5 text-muted">{meta}</p>
        </Skeleton>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
        <Skeleton loading={loading} shape="control">
          {quiz ? (
            <Link href={`/editor/${quiz.id}`} className={EDIT_LINK}>
              <PencilIcon className="text-muted" />
              Редактировать
            </Link>
          ) : (
            <span className={EDIT_LINK}>
              <PencilIcon className="text-muted" />
              Редактировать
            </span>
          )}
        </Skeleton>
        <Skeleton loading={loading} shape="control">
          {quiz ? (
            <Link href={`/play/${quiz.id}`} className={PLAY_LINK}>
              Играть →
            </Link>
          ) : (
            <span className={PLAY_LINK}>Играть →</span>
          )}
        </Skeleton>
      </div>
    </li>
  );
}
