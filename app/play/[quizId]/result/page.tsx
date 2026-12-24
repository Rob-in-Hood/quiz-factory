import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ResultScreen } from "@/components/player/result-screen";
import { ErrorPanel } from "@/components/ui/error-panel";
import { PageShell } from "@/components/ui/page-shell";
import { getQuiz } from "@/lib/db/repo";
import { runAction } from "@/lib/errors";
import { loadPlayerQuiz } from "@/lib/player-quiz";

// Страница результата читает викторину из базы, поэтому рендерится по запросу.
export const dynamic = "force-dynamic";

/** `1e3` и `0x10` — числа для `Number`, но не id, которые редактор стал бы кому-то присылать. */
function parseQuizId(id: string): number | null {
  return /^[1-9]\d*$/.test(id) ? Number(id) : null;
}

// Читает только базу: метаданные не должны тратить запрос к вики.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ quizId: string }>;
}): Promise<Metadata> {
  const { quizId } = await params;
  const id = parseQuizId(quizId);
  const quiz = id === null ? undefined : getQuiz(id);

  return {
    title: quiz ? `${quiz.title} — результат — Quiz Factory` : "Викторина не найдена — Quiz Factory",
  };
}

export default async function ResultPage({ params }: { params: Promise<{ quizId: string }> }) {
  const { quizId } = await params;
  const id = parseQuizId(quizId);

  if (id === null) notFound();

  // Строка проверяется до начала потоковой отдачи, поэтому неверный id отвечает 404, а не потоковой страницей.
  if (!getQuiz(id)) notFound();

  return (
    <PageShell className="max-w-3xl gap-8 sm:py-16">
      <Suspense fallback={<ResultScreen loading />}>
        <ResultContent quizId={id} />
      </Suspense>
    </PageShell>
  );
}

async function ResultContent({ quizId }: { quizId: number }) {
  const result = await runAction(`load quiz result ${quizId}`, async () => loadPlayerQuiz(quizId));
  if (!result.ok) {
    return <ErrorPanel error={result.error} titleAs="h1" />;
  }

  const view = result.data;
  // Обновление ленты может удалить строку между двумя чтениями; экран «не найдено» всё равно верен.
  if (view === null) notFound();

  return <ResultScreen quiz={view.quiz} topic={view.topic} questions={view.questions} />;
}
