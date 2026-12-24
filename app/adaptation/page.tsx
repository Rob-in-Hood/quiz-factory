import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EffectPanel } from "@/components/adaptation/effect-panel";
import { EventLog } from "@/components/adaptation/event-log";
import { ParametersPanel } from "@/components/adaptation/parameters-panel";
import { ResetControl } from "@/components/adaptation/reset-control";
import { ErrorPanel } from "@/components/ui/error-panel";
import { Eyebrow } from "@/components/ui/eyebrow";
import { PageShell } from "@/components/ui/page-shell";
import { loadAdaptation } from "@/lib/adaptation";
import { runAction } from "@/lib/errors";

// Экран читает базу при каждом заходе: журнал растёт с каждой завершённой попыткой.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Адаптация — Quiz Factory",
};

export default function AdaptationPage() {
  return (
    <PageShell className="max-w-3xl gap-8 sm:py-16">
      <nav className="text-sm">
        <Link
          href="/"
          className="link-muted"
        >
          ← Все темы
        </Link>
      </nav>

      <header className="flex flex-col gap-4">
        <Eyebrow>Адаптация</Eyebrow>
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
    </PageShell>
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
