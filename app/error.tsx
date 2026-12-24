"use client";

import { useEffect } from "react";
import { ErrorPanel } from "@/components/ui/error-panel";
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
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col justify-center gap-6 px-4 py-10 sm:px-8">
      <ErrorPanel error={RENDER_FAILED} digest={error.digest} titleAs="h1" onRetry={reset} />
    </main>
  );
}
