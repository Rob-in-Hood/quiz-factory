"use client";

import Link from "next/link";
import { useEffect } from "react";

/** A render failure never leaves a blank screen: the reason is logged and shown here. */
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
      <p className="text-xs font-medium uppercase tracking-widest text-accent">Ошибка</p>
      <h1 className="max-w-xl font-secondary text-3xl leading-tight font-medium text-ink sm:text-4xl">
        Не удалось показать страницу
      </h1>
      <p className="max-w-xl text-base text-muted">
        Подробности записаны в консоль, данные не потеряны. Попробуйте ещё раз — обычно помогает.
      </p>
      {error.digest ? (
        <p className="text-xs text-muted">Код для поиска в логах: {error.digest}</p>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-ticket bg-accent px-4 py-2 text-sm font-semibold text-surface transition ease-snappy hover:opacity-90"
        >
          Попробовать снова
        </button>
        <Link
          href="/"
          className="rounded-ticket border border-line px-4 py-2 text-sm font-semibold text-ink transition ease-snappy hover:border-accent"
        >
          На главную
        </Link>
      </div>
    </main>
  );
}
