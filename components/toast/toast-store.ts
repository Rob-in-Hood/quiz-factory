import { ERROR_KINDS, TOAST, TOAST_TONES, type ToastTone } from "../../lib/consts";
import type { ActionResult, AppError } from "../../lib/types";

/** A retry button runs a server action and shows its failure instead of swallowing it. */
export type ToastAction = {
  label: string;
  run: () => Promise<ActionResult<unknown> | void>;
};

export type ToastInput = {
  tone: ToastTone;
  title: string;
  message?: string;
  action?: ToastAction;
  durationMs?: number | null;
};

export type Toast = ToastInput & { id: number; createdAt: number };

export const RETRY_FAILED: AppError = {
  kind: ERROR_KINDS.unknown,
  title: "Повторить не удалось",
  message: "Попробуйте ещё раз чуть позже.",
  retryable: false,
};

/** Errors stay until dismissed, the rest fade out. */
export function durationFor(toast: ToastInput): number | null {
  if (toast.durationMs !== undefined) return toast.durationMs;
  if (toast.tone === TOAST_TONES.error) return null;
  return toast.tone === TOAST_TONES.success ? TOAST.successMs : TOAST.infoMs;
}

/** The same message within the dedupe window does not stack, and the stack has a cap. */
export function addToast(toasts: Toast[], input: ToastInput, now: number, id: number): Toast[] {
  const duplicate = toasts.find(
    (toast) =>
      toast.tone === input.tone &&
      toast.title === input.title &&
      toast.message === input.message &&
      now - toast.createdAt < TOAST.dedupeWindowMs,
  );
  if (duplicate) return toasts;

  return [...toasts, { ...input, id, createdAt: now }].slice(-TOAST.max);
}

export function dismissToast(toasts: Toast[], id: number): Toast[] {
  return toasts.filter((toast) => toast.id !== id);
}
