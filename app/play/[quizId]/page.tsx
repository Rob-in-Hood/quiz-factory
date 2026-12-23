import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { QuizPlayer } from "@/components/player/quiz-player";
import { ErrorPanel } from "@/components/ui/error-panel";
import { Panel } from "@/components/ui/panel";
import { DIFFICULTY_LABELS } from "@/components/ui/quiz-labels";
import { getQuiz } from "@/lib/db/repo";
import { runAction } from "@/lib/errors";
import { formatQuestionCount } from "@/lib/format";
import { loadPlayerQuiz } from "@/lib/player-quiz";

// The player reads the database, so the page renders on request.
export const dynamic = "force-dynamic";

/** `1e3` and `0x10` are numbers to `Number`, but not ids an editor would share. */
function parseQuizId(id: string): number | null {
  return /^[1-9]\d*$/.test(id) ? Number(id) : null;
}

// Reads the database only: metadata must not spend a wiki request.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ quizId: string }>;
}): Promise<Metadata> {
  const { quizId } = await params;
  const id = parseQuizId(quizId);
  const quiz = id === null ? undefined : getQuiz(id);

  return {
    title: quiz ? `${quiz.title} — Quiz Factory` : "Викторина не найдена — Quiz Factory",
  };
}

export default async function PlayPage({ params }: { params: Promise<{ quizId: string }> }) {
  const { quizId } = await params;
  const id = parseQuizId(quizId);

  if (id === null) notFound();

  const result = await runAction(`load player quiz ${id}`, async () => loadPlayerQuiz(id));
  if (!result.ok) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-8 px-4 py-10 sm:px-8 sm:py-16">
        <ErrorPanel error={result.error} titleAs="h1" />
      </main>
    );
  }

  const view = result.data;
  if (view === null) notFound();

  const { quiz, topic, adaptation, questions } = view;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-8 px-4 py-10 sm:px-8 sm:py-16">
      <nav className="text-sm">
        <Link
          href={`/topics/${topic.id}`}
          className="text-muted underline-offset-4 transition-colors ease-snappy hover:text-accent hover:underline"
        >
          ← {topic.title}
        </Link>
      </nav>

      <header className="flex flex-col gap-3">
        <p className="text-xs font-medium uppercase tracking-widest text-accent">Прохождение</p>
        <h1 className="max-w-2xl font-secondary text-4xl leading-[1.1] font-medium text-ink sm:text-5xl">
          {quiz.title}
        </h1>
        <p className="text-sm leading-relaxed text-muted">
          {DIFFICULTY_LABELS[quiz.difficulty] ?? "сложность не указана"} ·{" "}
          {formatQuestionCount(questions.length)}
        </p>
      </header>

      {questions.length === 0 ? (
        <Panel as="section" className="flex flex-col gap-2 p-5 sm:p-6">
          <h2 className="font-secondary text-xl leading-tight font-medium text-ink">
            В викторине нет вопросов
          </h2>
          <p className="max-w-xl text-sm leading-relaxed text-muted">
            Перегенерируйте набор для темы: новые вопросы появятся в новой викторине.
          </p>
        </Panel>
      ) : (
        <QuizPlayer quizId={quiz.id} questions={questions} adaptation={adaptation} />
      )}
    </main>
  );
}
