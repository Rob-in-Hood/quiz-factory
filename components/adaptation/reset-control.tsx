"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { resetAdaptationAction } from "../../app/adaptation/actions";
import { useToast } from "../toast/toast-provider";
import { Panel } from "../ui/panel";
import { Skeleton } from "../ui/skeleton";

/** The reset action of the adaptation screen: the parameters return to their initial values. */
export function ResetControl({ loading = false }: { loading?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [resetting, startReset] = useTransition();

  async function reset(): Promise<void> {
    const result = await resetAdaptationAction();
    if (!result.ok) {
      toast.reportError(result.error, () => reset());
      return;
    }

    toast.success(
      result.data.changes.length > 0
        ? "Адаптация сброшена"
        : "Параметры уже на начальных значениях",
    );
    router.refresh();
  }

  function runReset(): void {
    startReset(() => reset());
  }

  return (
    <Panel as="section" className="flex flex-wrap items-start justify-between gap-4 p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="font-secondary text-2xl leading-tight font-medium text-ink">
          Сброс адаптации
        </h2>
        <Skeleton loading={loading}>
          <p className="max-w-xl text-sm leading-relaxed text-muted">
            Возвращает параметры к начальным значениям и записывает сброс в журнал. Попытки и правки
            остаются на месте.
          </p>
        </Skeleton>
      </div>

      <Skeleton loading={loading} shape="control">
        <button
          type="button"
          disabled={resetting}
          onClick={runReset}
          className="rounded-ticket bg-accent px-4 py-2 text-sm font-semibold text-surface transition ease-snappy hover:bg-accent-strong disabled:opacity-60"
        >
          {resetting ? "Сбрасываем…" : "Сбросить адаптацию"}
        </button>
      </Skeleton>
    </Panel>
  );
}
