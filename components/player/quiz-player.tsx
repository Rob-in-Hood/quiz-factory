"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { finishAttemptAction } from "../../app/play/actions";
import {
  initialProgress,
  pickNextQuestion,
  recordAnswer,
  targetDifficulty,
  type AdaptationParams,
  type PlayerProgress,
} from "../../lib/adapt/select";
import type { PlayerOption, PlayerQuestion } from "../../lib/player";
import { savePlayerRun, type PlayerAnswerRecord } from "../../lib/player-run";
import { useToast } from "../toast/toast-provider";
import { Panel } from "../ui/panel";
import { DIFFICULTY_LABELS } from "../ui/quiz-labels";
import { Skeleton } from "../ui/skeleton";
import { MediaCredit } from "./media-credit";

const DIFFICULTY_LEVELS = [1, 2, 3];

type Props = {
  quizId: number;
  questions: readonly PlayerQuestion[];
  adaptation: AdaptationParams;
  loading?: boolean;
};

/** What one run keeps while it lasts: the player loop, the question in front of the player and the answers. */
type RunState = {
  progress: PlayerProgress;
  /** The target the current question was picked at; the mixed quiz pays extra above it. */
  target: number;
  current: PlayerQuestion | null;
  /** When the run opened: the recorded attempt starts here. */
  startedAt: number;
  askedAt: number;
  chosenId: number | null;
  answers: readonly PlayerAnswerRecord[];
};

function startRun(questions: readonly PlayerQuestion[], adaptation: AdaptationParams): RunState {
  const progress = initialProgress(adaptation);
  const target = targetDifficulty(progress, adaptation);
  const now = Date.now();

  // The next question is the unused one nearest to the target difficulty of the player loop.
  return {
    progress,
    target,
    current: pickNextQuestion(questions, target),
    startedAt: now,
    askedAt: now,
    chosenId: null,
    answers: [],
  };
}

/** One question at a time: options, immediate feedback with its source, and the way to the result. */
export function QuizPlayer({ quizId, questions, adaptation, loading = false }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [state, setState] = useState<RunState>(() => startRun(questions, adaptation));
  const [finishing, startFinishing] = useTransition();

  function choose(optionId: number): void {
    setState((current) => {
      if (current.current === null || current.chosenId !== null) return current;

      const chosen = current.current.options.find((option) => option.id === optionId);
      if (chosen === undefined) return current;

      return {
        ...current,
        chosenId: optionId,
        progress: recordAnswer(current.progress, chosen.isCorrect, adaptation),
        answers: [
          ...current.answers,
          {
            questionId: current.current.id,
            optionId,
            targetDifficulty: current.target,
            msSpent: Date.now() - current.askedAt,
          },
        ],
      };
    });
  }

  async function finish(answers: readonly PlayerAnswerRecord[], startedAt: number): Promise<void> {
    const payload = {
      quizId,
      startedAt,
      finishedAt: Date.now(),
      answers: answers.map((answer) => ({
        questionId: answer.questionId,
        optionId: answer.optionId,
        msSpent: answer.msSpent,
      })),
    };

    const result = await finishAttemptAction(payload);
    if (!result.ok) {
      toast.reportError(result.error, () => finishAttemptAction(payload));
    }

    // The result screen reads the browser copy, so a failed record still shows the score.
    router.push(`/play/${quizId}/result`);
  }

  function next(): void {
    if (state.current === null || state.chosenId === null || finishing) return;

    const asked = new Set(state.answers.map((answer) => answer.questionId));
    const remaining = questions.filter((question) => !asked.has(question.id));
    const following = pickNextQuestion(remaining, targetDifficulty(state.progress, adaptation));

    if (following === null) {
      if (!savePlayerRun({ quizId, answers: [...state.answers] })) {
        toast.info(
          "Результат не сохранился",
          "Браузер не дал сохранить ответы. Пройдите викторину ещё раз.",
        );
      }
      startFinishing(() => finish(state.answers, state.startedAt));
      return;
    }

    setState({
      ...state,
      current: following,
      target: targetDifficulty(state.progress, adaptation),
      askedAt: Date.now(),
      chosenId: null,
    });
  }

  const question = state.current;
  if (question === null) return null;

  const chosen = question.options.find((option) => option.id === state.chosenId) ?? null;
  const correct = question.options.find((option) => option.isCorrect) ?? null;
  const answered = chosen !== null;
  const isCorrect = chosen?.isCorrect === true;
  const index = state.answers.length - (state.chosenId === null ? 0 : 1);
  const last = index + 1 >= questions.length;

  return (
    <Panel as="section" className="flex flex-col gap-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Skeleton loading={loading} placeholder={`Вопрос ${index + 1} из ${questions.length}`}>
          <p className="text-xs font-medium uppercase tracking-widest text-accent">
            Вопрос {index + 1} из {questions.length}
          </p>
        </Skeleton>
        <Skeleton loading={loading} placeholder="Сложность: лёгкая">
          <DifficultyMeter difficulty={question.difficulty} />
        </Skeleton>
      </div>

      {loading || question.media ? (
        <Skeleton loading={loading} shape="control">
          {question.media ? (
            <figure className="flex flex-col gap-2">
              <div className="relative aspect-[4/3] w-full max-w-md overflow-hidden rounded-ticket bg-inset">
                {/* The wiki serves a sized thumb from its own CDN; the Next proxy turned a slow file into a 504. */}
                <Image
                  src={question.media.thumbUrl}
                  alt="Изображение к вопросу"
                  fill
                  unoptimized
                  className="object-cover"
                />
              </div>
              {/* The credit waits for the answer: a caption or a file page would give the topic away. */}
              {answered ? <MediaCredit media={question.media} /> : null}
            </figure>
          ) : (
            <div className="aspect-[4/3] w-full max-w-md rounded-ticket" />
          )}
        </Skeleton>
      ) : null}

      <Skeleton loading={loading} placeholder="Какой праздник отмечают в день зимнего солнцестояния?">
        <h2
          id={`question-prompt-${question.id}`}
          className="max-w-2xl font-secondary text-2xl leading-tight font-medium text-ink sm:text-3xl"
        >
          {question.prompt}
        </h2>
      </Skeleton>

      <div
        role="group"
        aria-labelledby={`question-prompt-${question.id}`}
        className="flex flex-col gap-2"
      >
        {question.options.map((option) => (
          <Skeleton key={option.id} loading={loading} shape="control">
            <button
              type="button"
              disabled={answered}
              onClick={() => choose(option.id)}
              className={optionClasses(option, state.chosenId)}
            >
              {option.text}
            </button>
          </Skeleton>
        ))}
      </div>

      {answered ? (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-ticket border border-line border-l-4 border-l-accent p-4"
        >
          <p className="text-sm font-semibold text-ink">{isCorrect ? "Верно" : "Неверно"}</p>
          {!isCorrect && correct ? (
            <p className="text-sm leading-relaxed text-muted">Правильный ответ: {correct.text}.</p>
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
          <button
            type="button"
            disabled={finishing}
            onClick={next}
            className="self-start rounded-ticket bg-accent px-4 py-2 text-sm font-semibold text-surface transition ease-snappy hover:bg-accent-strong disabled:opacity-60"
          >
            {last ? (finishing ? "Сохраняем результат…" : "Завершить") : "Следующий вопрос"}
          </button>
        </div>
      ) : null}
    </Panel>
  );
}

/** Three segments and a word: the difficulty of the question in front of the player. */
function DifficultyMeter({ difficulty }: { difficulty: number }) {
  const label = DIFFICULTY_LABELS[difficulty] ?? "сложность не указана";
  const level = Math.min(Math.max(Math.round(difficulty), 1), DIFFICULTY_LEVELS.length);

  return (
    <p className="flex items-center gap-2 text-xs leading-relaxed text-muted">
      <span>Сложность: {label}</span>
      <span aria-hidden="true" className="flex items-center gap-1">
        {DIFFICULTY_LEVELS.map((step) => (
          <span
            key={step}
            className={`h-1.5 w-5 rounded-full ${step <= level ? "bg-accent" : "bg-inset"}`}
          />
        ))}
      </span>
    </p>
  );
}

function optionClasses(option: PlayerOption, chosenId: number | null): string {
  const base =
    "rounded-ticket border px-4 py-3 text-left text-sm leading-relaxed transition ease-snappy";

  if (chosenId === null) {
    return `${base} border-line bg-surface text-ink hover:border-accent`;
  }
  if (option.isCorrect) {
    return `${base} border-accent bg-accent-soft font-semibold text-accent`;
  }
  if (option.id === chosenId) {
    return `${base} border-accent bg-accent text-surface`;
  }
  return `${base} border-line bg-surface text-muted`;
}
