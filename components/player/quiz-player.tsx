"use client";

import Image from "next/image";
import { useState } from "react";
import type { PlayerMedia, PlayerOption, PlayerQuestion } from "../../lib/player";
import { Panel } from "../ui/panel";
import { DIFFICULTY_LABELS } from "../ui/quiz-labels";

const DIFFICULTY_LEVELS = [1, 2, 3];

type Props = {
  questions: readonly PlayerQuestion[];
};

/** One question at a time: options, immediate feedback with its source, and the way to the next one. */
export function QuizPlayer({ questions }: Props) {
  const [index, setIndex] = useState(0);
  const [chosenId, setChosenId] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);

  function choose(optionId: number): void {
    setChosenId(optionId);
  }

  function next(): void {
    if (index + 1 >= questions.length) {
      setFinished(true);
      return;
    }

    setIndex(index + 1);
    setChosenId(null);
  }

  function restart(): void {
    setIndex(0);
    setChosenId(null);
    setFinished(false);
  }

  const question = questions[index];

  if (finished || question === undefined) {
    return (
      <Panel as="section" className="flex flex-col gap-4 p-5 sm:p-6">
        <p className="text-xs font-medium uppercase tracking-widest text-accent">Готово</p>
        <h2 className="font-secondary text-2xl leading-tight font-medium text-ink">
          Викторина пройдена
        </h2>
        <p className="max-w-xl text-sm leading-relaxed text-muted">
          Вы ответили на все вопросы. Можно пройти викторину ещё раз.
        </p>
        <button
          type="button"
          onClick={restart}
          className="self-start rounded-ticket bg-accent px-4 py-2 text-sm font-semibold text-surface transition ease-snappy hover:opacity-90"
        >
          Сыграть ещё раз
        </button>
      </Panel>
    );
  }

  const chosen = question.options.find((option) => option.id === chosenId) ?? null;
  const correct = question.options.find((option) => option.isCorrect) ?? null;
  const answered = chosen !== null;
  const isCorrect = chosen?.isCorrect === true;
  const last = index + 1 >= questions.length;

  return (
    <Panel as="section" className="flex flex-col gap-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-xs font-medium uppercase tracking-widest text-accent">
          Вопрос {index + 1} из {questions.length}
        </p>
        <DifficultyMeter difficulty={question.difficulty} />
      </div>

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
      ) : null}

      <h2
        id={`question-prompt-${question.id}`}
        className="max-w-2xl font-secondary text-2xl leading-tight font-medium text-ink sm:text-3xl"
      >
        {question.prompt}
      </h2>

      <div
        role="group"
        aria-labelledby={`question-prompt-${question.id}`}
        className="flex flex-col gap-2"
      >
        {question.options.map((option) => (
          <button
            key={option.id}
            type="button"
            disabled={answered}
            onClick={() => choose(option.id)}
            className={optionClasses(option, chosenId)}
          >
            {option.text}
          </button>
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
            onClick={next}
            className="self-start rounded-ticket bg-accent px-4 py-2 text-sm font-semibold text-surface transition ease-snappy hover:opacity-90"
          >
            {last ? "Завершить" : "Следующий вопрос"}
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

/** Author, licence and the file page, shown once the answer is in: the hidden file name cannot leak it. */
function MediaCredit({ media }: { media: PlayerMedia }) {
  return (
    <figcaption className="flex max-w-md flex-col gap-1 text-xs leading-snug text-muted">
      {media.caption ? <p className="text-sm leading-snug text-ink">{media.caption}</p> : null}
      <div>
        {/* A Commons author field is sometimes a whole note; the file page keeps the full text. */}
        <span className="line-clamp-2" title={media.author ?? undefined}>
          {media.author ?? "автор не указан"}
        </span>
        <span className="block">
          {media.license ?? "лицензия не указана"} ·{" "}
          <a
            href={media.filePageUrl}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2 transition-colors ease-snappy hover:text-accent"
          >
            страница файла
          </a>
        </span>
      </div>
    </figcaption>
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
  return `${base} border-line bg-surface text-muted opacity-70`;
}
