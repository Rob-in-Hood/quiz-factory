"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import type { QuizStrategy } from "../../lib/consts";
import { formatPointCount, formatPoints } from "../../lib/format";
import type { PlayerQuestion } from "../../lib/player";
import { readPlayerRun } from "../../lib/player-run";
import { buildQuizResult, type QuizResult, type ResultAnswer } from "../../lib/result";
import { Panel } from "../ui/panel";
import { DIFFICULTY_LABELS, SCORING_RULE_LABELS } from "../ui/quiz-labels";
import { Skeleton } from "../ui/skeleton";
import { MediaCredit } from "./media-credit";

/** Образец текста, который держит блок счёта и карточки разбора, пока прохождение читается. */
const SAMPLE = {
  percent: "60%",
  score: "3 из 5 баллов · верных ответов: 3 из 5",
  rule: "Правило начисления: 1 балл за каждый верный ответ.",
  cards: [0, 1],
  prompt: "Какой праздник отмечают в день зимнего солнцестояния?",
  answer: "Ваш ответ: Зимнее солнцестояние",
  badge: "Верно",
  meta: "Лёгкая · +1 балл",
  quote:
    "Зимнее солнцестояние — момент, когда Солнце проходит для Северного полушария через самую южную точку эклиптики.",
  source: "Источник: Зимнее солнцестояние",
};

type Props = {
  quizId: number;
  strategy: QuizStrategy;
  questions: readonly PlayerQuestion[];
  loading?: boolean;
};

type View = { state: "reading" } | { state: "empty" } | { state: "ready"; result: QuizResult };

/** Страница результата: счёт по стратегии викторины и разбор каждого ответа с его источником. */
export function QuizResultView({ quizId, strategy, questions, loading = false }: Props) {
  const [view, setView] = useState<View>({ state: "reading" });

  // Прохождение живёт в sessionStorage, поэтому браузер читает его после гидратации.
  useEffect(() => {
    if (loading) return;

    const run = readPlayerRun(quizId);
    if (run === null) {
      setView({ state: "empty" });
      return;
    }

    const result = buildQuizResult(strategy, questions, run);
    setView(result.answers.length === 0 ? { state: "empty" } : { state: "ready", result });
  }, [quizId, strategy, questions, loading]);

  if (!loading && view.state === "empty") return <EmptyResult quizId={quizId} />;

  const reading = loading || view.state === "reading";
  const result = !reading && view.state === "ready" ? view.result : null;
  const summary = result?.summary ?? null;
  const answers = result?.answers ?? [];
  const correctCount = result ? answers.filter((answer) => answer.isCorrect).length : 0;
  const showCards = loading || answers.length > 0;

  return (
    <div className="flex flex-col gap-8">
      <Panel as="section" className="flex flex-col gap-4 p-5 sm:p-6">
        <p className="text-xs font-medium uppercase tracking-widest text-accent">Счёт</p>
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <Skeleton loading={reading} placeholder={SAMPLE.percent}>
            <p className="font-secondary text-4xl leading-none font-medium tabular-nums text-ink sm:text-5xl">
              {summary ? `${summary.percent}%` : ""}
            </p>
          </Skeleton>
          <Skeleton loading={reading} placeholder={SAMPLE.score}>
            <p className="text-sm leading-relaxed text-muted">
              {summary
                ? `${formatPoints(summary.score)} из ${formatPointCount(summary.total)} · верных ответов: ${correctCount} из ${answers.length}`
                : ""}
            </p>
          </Skeleton>
        </div>
        <Skeleton loading={reading} placeholder={SAMPLE.rule}>
          <p className="max-w-xl text-sm leading-relaxed text-muted">
            Правило начисления: {SCORING_RULE_LABELS[strategy]}
          </p>
        </Skeleton>
        <Skeleton loading={reading} shape="control" className="self-start">
          <Link
            href={`/play/${quizId}`}
            className="self-start rounded-ticket bg-accent px-4 py-2 text-sm font-semibold text-surface transition ease-snappy hover:bg-accent-strong"
          >
            Сыграть ещё раз
          </Link>
        </Skeleton>
        <Skeleton loading={reading} shape="control" className="self-start">
          <Link
            href="/adaptation"
            className="self-start rounded-ticket border border-line px-4 py-2 text-sm font-semibold text-ink transition ease-snappy hover:border-accent"
          >
            Адаптация →
          </Link>
        </Skeleton>
      </Panel>

      {showCards ? (
        <section className="flex flex-col gap-4">
          <h2 className="font-secondary text-2xl leading-tight font-medium text-ink">
            Разбор ответов
          </h2>
          <ul className="flex flex-col gap-4">
            {loading
              ? SAMPLE.cards.map((slot) => (
                  <li key={slot}>
                    <ReviewCard index={slot} loading />
                  </li>
                ))
              : answers.map((answer, index) => (
                  <li key={answer.question.id}>
                    <ReviewCard answer={answer} index={index} />
                  </li>
                ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

/** Один отвеченный вопрос: что выбрал игрок, верный вариант, цитата и её источник. */
function ReviewCard({
  answer,
  index,
  loading = false,
}: {
  answer?: ResultAnswer;
  index: number;
  loading?: boolean;
}) {
  const question = answer?.question;
  const isCorrect = answer?.isCorrect ?? true;
  const points = answer?.points ?? 1;
  const difficulty = question?.difficulty ?? 1;
  const media = question?.media ?? null;
  const chosenText = answer?.chosenText ?? null;
  const correctText = answer?.correctText ?? null;
  const quote = question?.quote ?? null;
  const source = question?.source ?? null;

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
        <Skeleton loading={loading} placeholder={`Вопрос ${index + 1}`}>
          <h3 className="font-secondary text-xl leading-tight font-medium text-ink">
            Вопрос {index + 1}
          </h3>
        </Skeleton>
        <Skeleton loading={loading} shape="control" placeholder={SAMPLE.badge}>
          <span
            className={`rounded-ticket px-2 py-0.5 text-xs font-semibold ${
              isCorrect ? "bg-accent-soft text-accent" : "bg-inset text-muted"
            }`}
          >
            {isCorrect ? "Верно" : "Неверно"}
          </span>
        </Skeleton>
        <Skeleton loading={loading} placeholder={SAMPLE.meta}>
          <span className="text-xs leading-relaxed text-muted">
            {DIFFICULTY_LABELS[difficulty] ?? "сложность не указана"} ·{" "}
            {points > 0 ? `+${formatPointCount(points)}` : formatPointCount(0)}
          </span>
        </Skeleton>
      </div>

      {media ? (
        <figure className="flex flex-col gap-2">
          <div className="relative aspect-[4/3] w-full max-w-xs overflow-hidden rounded-ticket bg-inset">
            <Image
              src={media.thumbUrl}
              alt="Изображение к вопросу"
              fill
              unoptimized
              className="object-cover"
            />
          </div>
          <MediaCredit media={media} />
        </figure>
      ) : null}

      <Skeleton loading={loading} placeholder={SAMPLE.prompt}>
        <p className="max-w-2xl font-secondary text-xl leading-snug font-medium text-ink">
          {question?.prompt}
        </p>
      </Skeleton>

      <Skeleton loading={loading} placeholder={SAMPLE.answer}>
        <div className="flex flex-col gap-1 text-sm leading-relaxed">
          <p className="text-ink">
            Ваш ответ:{" "}
            <span className={isCorrect ? "font-semibold text-accent" : "font-semibold"}>
              {chosenText ?? "не сохранён"}
            </span>
          </p>
          {!isCorrect && correctText ? (
            <p className="text-muted">Правильный ответ: {correctText}</p>
          ) : null}
        </div>
      </Skeleton>

      <Skeleton loading={loading} placeholder={SAMPLE.quote}>
        {quote ? (
          <blockquote className="border-l-2 border-line pl-3 text-sm leading-relaxed text-muted">
            {quote}
          </blockquote>
        ) : (
          <p className="text-sm leading-relaxed text-muted">Цитата-источник не сохранена.</p>
        )}
      </Skeleton>

      <Skeleton loading={loading} placeholder={SAMPLE.source}>
        {sourceLine}
      </Skeleton>
    </Panel>
  );
}

/** Страница результата, открытая без завершённого прохождения: показывать нечего, поэтому она предлагает пройти викторину. */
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
