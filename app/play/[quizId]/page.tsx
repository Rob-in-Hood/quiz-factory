import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PlayerScreen } from "@/components/player/player-screen";
import { ErrorPanel } from "@/components/ui/error-panel";
import { getQuiz } from "@/lib/db/repo";
import { runAction } from "@/lib/errors";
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

  // The row is checked before anything streams, so a bad id answers 404 and not a streamed page.
  if (!getQuiz(id)) notFound();

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-8 px-4 py-10 sm:px-8 sm:py-16">
      <Suspense fallback={<PlayerScreen loading />}>
        <PlayerContent quizId={id} />
      </Suspense>
    </main>
  );
}

async function PlayerContent({ quizId }: { quizId: number }) {
  const result = await runAction(`load player quiz ${quizId}`, async () => loadPlayerQuiz(quizId));
  if (!result.ok) {
    return <ErrorPanel error={result.error} titleAs="h1" />;
  }

  const view = result.data;
  // A feed refresh can drop the row between the two reads; the not-found screen is still correct.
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
