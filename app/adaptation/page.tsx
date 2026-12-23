import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EffectPanel } from "@/components/adaptation/effect-panel";
import { EventLog } from "@/components/adaptation/event-log";
import { ParametersPanel } from "@/components/adaptation/parameters-panel";
import { ResetControl } from "@/components/adaptation/reset-control";
import { ErrorPanel } from "@/components/ui/error-panel";
import { loadAdaptation } from "@/lib/adaptation";
import { runAction } from "@/lib/errors";

// The screen reads the database on every visit: the log grows with every finished attempt.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Адаптация — Quiz Factory",
};

export default function AdaptationPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-8 px-4 py-10 sm:px-8 sm:py-16">
      <nav className="text-sm">
        <Link
          href="/"
          className="text-muted underline-offset-4 transition-colors ease-snappy hover:text-accent hover:underline"
        >
          ← Все темы
        </Link>
      </nav>

      <header className="flex flex-col gap-4">
        <p className="text-xs font-medium uppercase tracking-widest text-accent">Адаптация</p>
        <h1 className="max-w-2xl font-secondary text-4xl leading-[1.1] font-medium text-ink sm:text-5xl">
          Как сложность подстраивается под игрока
        </h1>
        <p className="max-w-xl text-base leading-relaxed text-muted">
          Ответы игрока двигают сложность следующего вопроса, а точность завершённых попыток —
          общее смещение цели.
        </p>
      </header>

      <Suspense
        fallback={
          <>
            <EffectPanel loading />
            <ParametersPanel loading />
            <EventLog loading />
            <ResetControl loading />
          </>
        }
      >
        <AdaptationContent />
      </Suspense>
    </main>
  );
}

async function AdaptationContent() {
  const result = await runAction("load adaptation", async () => loadAdaptation());
  if (!result.ok) {
    return <ErrorPanel error={result.error} titleAs="h1" />;
  }

  const { params, events } = result.data;

  return (
    <>
      <EffectPanel params={params} />
      <ParametersPanel params={params} />
      <EventLog events={events} />
      <ResetControl />
    </>
  );
}
