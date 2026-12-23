"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { QuizStrategy } from "../../lib/consts";
import { formatPointCount, formatPoints } from "../../lib/format";
import type { PlayerQuestion } from "../../lib/player";
import { readPlayerRun } from "../../lib/player-run";
import { buildQuizResult, type QuizResult, type ResultAnswer } from "../../lib/result";
import { Panel } from "../ui/panel";
import { DIFFICULTY_LABELS, SCORING_RULE_LABELS } from "../ui/quiz-labels";
import { MediaCredit } from "./media-credit";

type Props = {
  quizId: number;
  strategy: QuizStrategy;
  questions: readonly PlayerQuestion[];
};

type View = { state: "reading" } | { state: "empty" } | { state: "ready"; result: QuizResult };

/** The result page: the score by the quiz strategy and the review of every answer with its source. */
export function QuizResultView({ quizId, strategy, questions }: Props) {
  const [view, setView] = useState<View>({ state: "reading" });

  // The run lives in sessionStorage, so the browser reads it after hydration.
  useEffect(() => {
    const run = readPlayerRun(quizId);
    if (run === null) {
      setView({ state: "empty" });
      return;
    }

    const result = buildQuizResult(strategy, questions, run);
    setView(result.answers.length === 0 ? { state: "empty" } : { state: "ready", result });
  }, [quizId, strategy, questions]);

  if (view.state === "reading") return <ResultSkeleton />;
  if (view.state === "empty") return <EmptyResult quizId={quizId} />;

  const { summary, answers } = view.result;
  const correctCount = answers.filter((answer) => answer.isCorrect).length;

  return (
    <div className="flex flex-col gap-8">
      <Panel as="section" className="flex flex-col gap-4 p-5 sm:p-6">
        <p className="text-xs font-medium uppercase tracking-widest text-accent">Счёт</p>
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <p className="font-secondary text-4xl leading-none font-medium tabular-nums text-ink sm:text-5xl">
            {summary.percent}%
          </p>
          <p className="text-sm leading-relaxed text-muted">
            {formatPoints(summary.score)} из {formatPointCount(summary.total)} · верных ответов:{" "}
            {correctCount} из {answers.length}
          </p>
        </div>
        <p className="max-w-xl text-sm leading-relaxed text-muted">
          Правило начисления: {SCORING_RULE_LABELS[strategy]}
        </p>
        <Link
          href={`/play/${quizId}`}
          className="self-start rounded-ticket bg-accent px-4 py-2 text-sm font-semibold text-surface transition ease-snappy hover:bg-accent-strong"
        >
          Сыграть ещё раз
        </Link>
        <Link
          href="/adaptation"
          className="self-start rounded-ticket border border-line px-4 py-2 text-sm font-semibold text-ink transition ease-snappy hover:border-accent"
        >
          Адаптация →
        </Link>
      </Panel>

      <section className="flex flex-col gap-4">
        <h2 className="font-secondary text-2xl leading-tight font-medium text-ink">
          Разбор ответов
        </h2>
        <ul className="flex flex-col gap-4">
          {answers.map((answer, index) => (
            <li key={answer.question.id}>
              <ReviewCard answer={answer} index={index} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** One answered question: what the player chose, the correct option, the quote and its source. */
function ReviewCard({ answer, index }: { answer: ResultAnswer; index: number }) {
  return (
    <Panel as="article" className="flex flex-col gap-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="font-secondary text-xl leading-tight font-medium text-ink">
          Вопрос {index + 1}
        </h3>
        <span
          className={`rounded-ticket px-2 py-0.5 text-xs font-semibold ${
            answer.isCorrect ? "bg-accent-soft text-accent" : "bg-inset text-muted"
          }`}
        >
          {answer.isCorrect ? "Верно" : "Неверно"}
        </span>
        <span className="text-xs leading-relaxed text-muted">
          {DIFFICULTY_LABELS[answer.question.difficulty] ?? "сложность не указана"} ·{" "}
          {answer.points > 0 ? `+${formatPointCount(answer.points)}` : formatPointCount(0)}
        </span>
      </div>

      {answer.question.media ? (
        <figure className="flex flex-col gap-2">
          <div className="relative aspect-[4/3] w-full max-w-xs overflow-hidden rounded-ticket bg-inset">
            <Image
              src={answer.question.media.thumbUrl}
              alt="Изображение к вопросу"
              fill
              unoptimized
              className="object-cover"
            />
          </div>
          <MediaCredit media={answer.question.media} />
        </figure>
      ) : null}

      <p className="max-w-2xl font-secondary text-xl leading-snug font-medium text-ink">
        {answer.question.prompt}
      </p>

      <div className="flex flex-col gap-1 text-sm leading-relaxed">
        <p className="text-ink">
          Ваш ответ:{" "}
          <span className={answer.isCorrect ? "font-semibold text-accent" : "font-semibold"}>
            {answer.chosenText ?? "не сохранён"}
          </span>
        </p>
        {!answer.isCorrect && answer.correctText ? (
          <p className="text-muted">Правильный ответ: {answer.correctText}</p>
        ) : null}
      </div>

      {answer.question.quote ? (
        <blockquote className="border-l-2 border-line pl-3 text-sm leading-relaxed text-muted">
          {answer.question.quote}
        </blockquote>
      ) : (
        <p className="text-sm leading-relaxed text-muted">Цитата-источник не сохранена.</p>
      )}

      {answer.question.source ? (
        <p className="text-xs leading-relaxed text-muted">
          Источник:{" "}
          <a
            href={answer.question.source.url}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2 transition-colors ease-snappy hover:text-accent"
          >
            {answer.question.source.title}
          </a>
        </p>
      ) : (
        <p className="text-xs leading-relaxed text-accent">У вопроса нет источника.</p>
      )}
    </Panel>
  );
}

/** Shown for the frame the browser needs to read the stored run. */
function ResultSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <div
        aria-hidden="true"
        className="flex animate-pulse flex-col gap-4 rounded-card bg-surface p-5 shadow-card sm:p-6"
      >
        <div className="h-3 w-24 rounded bg-inset" />
        <div className="h-10 w-32 rounded bg-inset" />
        <div className="h-3 w-2/3 rounded bg-inset" />
        <div className="h-3 w-1/2 rounded bg-inset" />
      </div>
      <p className="sr-only">Читаем результат…</p>
    </div>
  );
}

/** A result page opened without a finished run: no score to show yet, so it offers the playthrough. */
function EmptyResult({ quizId }: { quizId: number }) {
  return (
    <Panel as="section" className="flex flex-col gap-4 p-5 sm:p-6">
      <h2 className="font-secondary text-2xl leading-tight font-medium text-ink">
        Результат не найден
      </h2>
      <p className="max-w-xl text-sm leading-relaxed text-muted">
        Пройдите викторину до конца — счёт и разбор ответов появятся на этой странице.
      </p>
      <Link
        href={`/play/${quizId}`}
        className="self-start rounded-ticket bg-accent px-4 py-2 text-sm font-semibold text-surface transition ease-snappy hover:bg-accent-strong"
      >
        Играть
      </Link>
    </Panel>
  );
}
