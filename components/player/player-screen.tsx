import Link from "next/link";
import { DEFAULT_ADAPTATION_PARAMS, type AdaptationParams } from "../../lib/adapt/select";
import { formatQuestionCount } from "../../lib/format";
import type { PlayerQuestion, PlayerQuiz } from "../../lib/player";
import { Panel } from "../ui/panel";
import { DIFFICULTY_LABELS } from "../ui/quiz-labels";
import { Skeleton } from "../ui/skeleton";
import { QuizPlayer } from "./quiz-player";

/** Образец текста, который держит заголовок, пока викторина читается. */
const SAMPLE = {
  quiz: "Что это за тема?",
  meta: "Лёгкая · 5 вопросов",
};

const SAMPLE_QUESTIONS: PlayerQuestion[] = Array.from({ length: 5 }, (_, index) => {
  const base = (index + 1) * 10;
  return {
    id: base,
    prompt: "Какой праздник отмечают в день зимнего солнцестояния?",
    quote: null,
    difficulty: 1,
    source: null,
    media: null,
    options: [
      { id: base + 1, text: "Зимнее солнцестояние", isCorrect: true },
      { id: base + 2, text: "Летнее солнцестояние", isCorrect: false },
      { id: base + 3, text: "День весеннего равноденствия", isCorrect: false },
      { id: base + 4, text: "День осеннего равноденствия", isCorrect: false },
    ],
  };
});

type Props = {
  quiz?: PlayerQuiz["quiz"];
  topic?: { id: number; title: string };
  adaptation?: AdaptationParams;
  questions?: readonly PlayerQuestion[];
  loading?: boolean;
};

/** Экран плеера: одна и та же разметка, пока викторина читается и когда она уже пришла. */
export function PlayerScreen({
  quiz,
  topic,
  adaptation = DEFAULT_ADAPTATION_PARAMS,
  questions = [],
  loading = false,
}: Props) {
  const topicTitle = topic?.title ?? "";

  let meta = "";
  if (quiz) {
    meta = `${DIFFICULTY_LABELS[quiz.difficulty] ?? "сложность не указана"} · ${formatQuestionCount(questions.length)}`;
  }

  return (
    <>
      <nav className="text-sm">
        <Skeleton loading={loading} className="w-fit" placeholder="← Зимнее солнцестояние">
          {topic ? (
            <Link
              href={`/topics/${topic.id}`}
              className="text-muted underline-offset-4 transition-colors ease-snappy hover:text-accent hover:underline"
            >
              ← {topicTitle}
            </Link>
          ) : (
            <span className="text-muted">← {topicTitle}</span>
          )}
        </Skeleton>
      </nav>

      <header className="flex flex-col gap-3">
        <p className="text-xs font-medium uppercase tracking-widest text-accent">Прохождение</p>
        <Skeleton loading={loading} placeholder={SAMPLE.quiz}>
          <h1 className="max-w-2xl font-secondary text-4xl leading-[1.1] font-medium text-ink sm:text-5xl">
            {quiz?.title}
          </h1>
        </Skeleton>
        <Skeleton loading={loading} placeholder={SAMPLE.meta}>
          <p className="text-sm leading-relaxed text-muted">{meta}</p>
        </Skeleton>
      </header>

      {loading ? (
        <QuizPlayer quizId={0} questions={SAMPLE_QUESTIONS} adaptation={adaptation} loading />
      ) : questions.length === 0 ? (
        <Panel as="section" className="flex flex-col gap-2 p-5 sm:p-6">
          <h2 className="font-secondary text-xl leading-tight font-medium text-ink">
            В викторине нет вопросов
          </h2>
          <p className="max-w-xl text-sm leading-relaxed text-muted">
            Перегенерируйте набор для темы: новые вопросы появятся в новой викторине.
          </p>
        </Panel>
      ) : (
        <QuizPlayer quizId={quiz?.id ?? 0} questions={questions} adaptation={adaptation} />
      )}
    </>
  );
}
