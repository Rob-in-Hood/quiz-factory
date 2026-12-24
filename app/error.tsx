"use client";

import { useEffect } from "react";
import { ErrorPanel } from "@/components/ui/error-panel";
import { PageShell } from "@/components/ui/page-shell";
import { ERROR_KINDS } from "@/lib/consts";
import type { AppError } from "@/lib/types";

const RENDER_FAILED: AppError = {
  kind: ERROR_KINDS.unknown,
  title: "Не удалось показать страницу",
  message: "Подробности записаны в консоль, данные не потеряны. Попробуйте ещё раз — обычно помогает.",
  retryable: true,
};

/** Сбой рендера никогда не оставляет пустой экран: причина пишется в лог и показывается здесь. */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[render]", error);
  }, [error]);

  return (
    <PageShell className="max-w-3xl justify-center gap-6">
      <ErrorPanel error={RENDER_FAILED} digest={error.digest} titleAs="h1" onRetry={reset} />
    </PageShell>
  );
}
