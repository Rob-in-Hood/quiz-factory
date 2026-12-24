import Link from "next/link";
import { QUIZ_STRATEGIES } from "../../lib/consts";
import { formatQuestionCount } from "../../lib/format";
import type { PlayerQuestion, PlayerQuiz } from "../../lib/player";
import { DIFFICULTY_LABELS } from "../ui/quiz-labels";
import { Skeleton } from "../ui/skeleton";
import { QuizResultView } from "./quiz-result";

/** Образец текста, который держит заголовок, пока викторина читается. */
const SAMPLE = {
  quiz: "Разминка",
  meta: "Лёгкая · 5 вопросов",
};

type Props = {
  quiz?: PlayerQuiz["quiz"];
  topic?: { id: number; title: string };
  questions?: readonly PlayerQuestion[];
  loading?: boolean;
};

/** Экран результата: одна и та же разметка, пока викторина читается и когда она уже пришла. */
export function ResultScreen({ quiz, topic, questions = [], loading = false }: Props) {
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
        <p className="text-xs font-medium uppercase tracking-widest text-accent">Результат</p>
        <Skeleton loading={loading} placeholder={SAMPLE.quiz}>
          <h1 className="max-w-2xl font-secondary text-4xl leading-[1.1] font-medium text-ink sm:text-5xl">
            {quiz?.title}
          </h1>
        </Skeleton>
        <Skeleton loading={loading} placeholder={SAMPLE.meta}>
          <p className="text-sm leading-relaxed text-muted">{meta}</p>
        </Skeleton>
      </header>

      <QuizResultView
        quizId={quiz?.id ?? 0}
        strategy={quiz?.strategy ?? QUIZ_STRATEGIES.leadFacts}
        questions={questions}
        loading={loading}
      />
    </>
  );
}
