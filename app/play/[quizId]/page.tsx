import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PlayerScreen } from "@/components/player/player-screen";
import { ErrorPanel } from "@/components/ui/error-panel";
import { PageShell } from "@/components/ui/page-shell";
import { getQuiz } from "@/lib/db/repo";
import { runAction } from "@/lib/errors";
import { loadPlayerQuiz } from "@/lib/player-quiz";

// Плеер читает базу, поэтому страница рендерится по запросу.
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
    title: quiz ? `${quiz.title} — Quiz Factory` : "Викторина не найдена — Quiz Factory",
  };
}

export default async function PlayPage({ params }: { params: Promise<{ quizId: string }> }) {
  const { quizId } = await params;
  const id = parseQuizId(quizId);

  if (id === null) notFound();

  // Строка проверяется до начала потоковой отдачи, поэтому неверный id отвечает 404, а не потоковой страницей.
  if (!getQuiz(id)) notFound();

  return (
    <PageShell className="max-w-3xl gap-8 sm:py-16">
      <Suspense fallback={<PlayerScreen loading />}>
        <PlayerContent quizId={id} />
      </Suspense>
    </PageShell>
  );
}

async function PlayerContent({ quizId }: { quizId: number }) {
  const result = await runAction(`load player quiz ${quizId}`, async () => loadPlayerQuiz(quizId));
  if (!result.ok) {
    return <ErrorPanel error={result.error} titleAs="h1" />;
  }

  const view = result.data;
  // Обновление ленты может удалить строку между двумя чтениями; экран «не найдено» всё равно верен.
  if (view === null) notFound();

  return (
    <PlayerScreen
      quiz={view.quiz}
      topic={view.topic}
      adaptation={view.adaptation}
      questions={view.questions}
    />
  );
}
