"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

/** Перезапускает упавший рендер; вызывающий со своим сбросом (граница ошибки) может его передать. */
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
      className="action-primary"
    >
      {pending ? "Повторяем…" : "Повторить"}
    </button>
  );
}
