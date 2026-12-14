"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { TOAST_TONES } from "../../lib/consts";
import type { ActionResult, AppError } from "../../lib/types";
import { ToastViewport } from "./toast-viewport";
import {
  RETRY_FAILED,
  addToast,
  dismissToast,
  type Toast,
  type ToastInput,
} from "./toast-store";

export type ToastApi = {
  show: (input: ToastInput) => void;
  dismiss: (id: number) => void;
  reportError: (error: AppError, retry?: () => Promise<ActionResult<unknown> | void>) => void;
  success: (title: string, message?: string) => void;
  info: (title: string, message?: string) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

/** Outside the provider the hook fails loudly: a silent no-op would hide errors. */
export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error("useToast вызван вне ToastProvider");
  return api;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const lastId = useRef(0);

  const show = useCallback((input: ToastInput) => {
    lastId.current += 1;
    const id = lastId.current;
    setToasts((current) => addToast(current, input, Date.now(), id));
  }, []);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => dismissToast(current, id));
  }, []);

  const reportError = useCallback<ToastApi["reportError"]>(
    (error, retry) => {
      show({
        tone: TOAST_TONES.error,
        title: error.title,
        message: error.message,
        action: error.retryable && retry ? { label: "Повторить", run: retry } : undefined,
      });
    },
    [show],
  );

  const success = useCallback(
    (title: string, message?: string) => show({ tone: TOAST_TONES.success, title, message }),
    [show],
  );

  const info = useCallback(
    (title: string, message?: string) => show({ tone: TOAST_TONES.info, title, message }),
    [show],
  );

  const run = useCallback(
    async (toast: Toast) => {
      if (!toast.action) return;
      dismiss(toast.id);

      let result: ActionResult<unknown> | void;
      try {
        result = await toast.action.run();
      } catch (error) {
        console.error("[toast] retry failed", error);
        reportError(RETRY_FAILED);
        return;
      }

      if (result && !result.ok) reportError(result.error);
    },
    [dismiss, reportError],
  );

  const api = useMemo<ToastApi>(
    () => ({ show, dismiss, reportError, success, info }),
    [show, dismiss, reportError, success, info],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismiss} onRun={run} />
    </ToastContext.Provider>
  );
}
