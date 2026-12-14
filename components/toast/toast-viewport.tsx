"use client";

import { useEffect } from "react";
import { TOAST_TONES } from "../../lib/consts";
import { durationFor, type Toast } from "./toast-store";

type Props = {
  toasts: Toast[];
  onDismiss: (id: number) => void;
  onRun: (toast: Toast) => void;
};

export function ToastViewport({ toasts, onDismiss, onRun }: Props) {
  useEffect(() => {
    if (toasts.length === 0) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      onDismiss(toasts[toasts.length - 1].id);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toasts, onDismiss]);

  return (
    <div
      aria-label="Уведомления"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col gap-2 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-96"
    >
      {toasts.map((toast) => (
        <ToastCard key={toast.id} toast={toast} onDismiss={onDismiss} onRun={onRun} />
      ))}
    </div>
  );
}

function ToastCard({ toast, onDismiss, onRun }: { toast: Toast } & Pick<Props, "onDismiss" | "onRun">) {
  const duration = durationFor(toast);

  useEffect(() => {
    if (duration === null) return;

    const timer = window.setTimeout(() => onDismiss(toast.id), duration);
    return () => window.clearTimeout(timer);
  }, [duration, toast.id, onDismiss]);

  return (
    <div
      role={toast.tone === TOAST_TONES.error ? "alert" : "status"}
      className={`pointer-events-auto rounded-ticket border bg-surface px-4 py-3 shadow-lg ${
        toast.tone === TOAST_TONES.error ? "border-line border-l-4 border-l-accent" : "border-line"
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink">{toast.title}</p>
          {toast.message ? <p className="mt-1 text-sm text-muted">{toast.message}</p> : null}
        </div>
        <button
          type="button"
          onClick={() => onDismiss(toast.id)}
          aria-label="Закрыть уведомление"
          className="-mr-1 rounded px-2 py-1 text-lg leading-none text-muted transition ease-snappy hover:text-ink"
        >
          ×
        </button>
      </div>

      {toast.action ? (
        <button
          type="button"
          onClick={() => onRun(toast)}
          className="mt-3 text-sm font-semibold text-accent underline-offset-4 transition ease-snappy hover:underline"
        >
          {toast.action.label}
        </button>
      ) : null}
    </div>
  );
}
