"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

/** Re-runs the failed render; a caller with its own reset (the error boundary) may pass it. */
export function RetryButton({ onRetry }: { onRetry?: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        startTransition(() => {
          if (onRetry) onRetry();
          else router.refresh();
        })
      }
      className="rounded-ticket bg-accent px-4 py-2 text-sm font-semibold text-surface transition ease-snappy hover:bg-accent-strong disabled:opacity-60"
    >
      {pending ? "Повторяем…" : "Повторить"}
    </button>
  );
}
