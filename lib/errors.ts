import { z } from "zod";
import { WikimediaError } from "./sources/wikimedia";
import type { ActionResult, AppError } from "./types";

/** Total mapping: every failure turns into a message a person can read and act on. */
export function toAppError(error: unknown): AppError {
  if (error instanceof WikimediaError) return fromWikimedia(error);
  if (isSqliteError(error)) return fromSqlite(error);
  if (error instanceof z.ZodError) return fromValidation();
  if (errorCode(error) === "UNAUTHORIZED") return fromAuth();
  return fromUnknown();
}

function fromWikimedia(error: WikimediaError): AppError {
  switch (error.kind) {
    case "timeout":
      return {
        kind: "timeout",
        title: "Источник не ответил",
        message: "Википедия не ответила вовремя. Проверьте интернет и попробуйте снова.",
        retryable: true,
      };
    case "network":
      return {
        kind: "network",
        title: "Нет связи с источником",
        message: "Не удалось получить данные из Википедии. Проверьте подключение и попробуйте снова.",
        retryable: true,
      };
    case "http":
      return fromStatus(error);
    case "schema":
      return {
        kind: "unknown",
        title: "Неожиданный ответ источника",
        message: "Википедия вернула данные в незнакомом формате. Подробности записаны в консоль.",
        retryable: false,
      };
    case "cache":
      return {
        kind: "storage",
        title: "Проблема с локальным кэшем",
        message: "Не удалось прочитать или сохранить кэш. Если это повторяется, запустите pnpm reset.",
        retryable: false,
      };
    case "missing":
      return {
        kind: "notFound",
        title: "Ничего не найдено",
        message: "Такой статьи или рейтинга пока нет.",
        retryable: error.retryable,
      };
    case "config":
      return {
        kind: "unknown",
        title: "Ошибка в настройках",
        message: "Проект Википедии не распознан. Проверьте WIKI_PROJECT в .env.local.",
        retryable: false,
      };
  }
}

function fromStatus(error: WikimediaError): AppError {
  if (error.status === 429) {
    const seconds = error.retryAfterMs ? Math.ceil(error.retryAfterMs / 1000) : 60;
    return {
      kind: "network",
      title: "Слишком много запросов",
      message: `Википедия просит подождать ${seconds} с перед следующей попыткой.`,
      retryable: true,
    };
  }

  if (error.status === 404) {
    return {
      kind: "notFound",
      title: "Источник не нашёл данные",
      message: "Википедия не знает такой страницы или ещё не опубликовала данные.",
      retryable: error.retryable,
    };
  }

  if (error.status !== undefined && error.status >= 500) {
    return {
      kind: "network",
      title: "Источник временно недоступен",
      message: "Википедия отвечает ошибкой. Нажмите «Повторить» — обычно помогает.",
      retryable: error.retryable,
    };
  }

  return {
    kind: "network",
    title: "Источник отказал в запросе",
    message: "Википедия не приняла запрос. Подробности записаны в консоль.",
    retryable: error.retryable,
  };
}

function fromSqlite(error: unknown): AppError {
  if (message(error).includes("UNIQUE constraint")) {
    return {
      kind: "conflict",
      title: "Такая запись уже есть",
      message: "Эти данные уже сохранены. Обновите страницу, чтобы увидеть актуальное состояние.",
      retryable: false,
    };
  }

  return {
    kind: "storage",
    title: "Не удалось сохранить изменения",
    message: "Данные не потеряны. Повторите действие, а если ошибка останется — запустите pnpm reset.",
    retryable: true,
  };
}

function fromValidation(): AppError {
  return {
    kind: "validation",
    title: "Проверьте поля",
    message: "Часть данных заполнена неверно. Исправьте и повторите.",
    retryable: false,
  };
}

function fromAuth(): AppError {
  return {
    kind: "auth",
    title: "Нужно войти снова",
    message: "Сессия истекла. Войдите, чтобы продолжить.",
    retryable: false,
  };
}

function fromUnknown(): AppError {
  return {
    kind: "unknown",
    title: "Что-то пошло не так",
    message: "Мы записали подробности в консоль. Попробуйте ещё раз.",
    retryable: true,
  };
}

/** Server actions go through here: the original error is logged, the client gets a message. */
export async function runAction<T>(
  label: string,
  work: () => Promise<T>,
): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    console.error(`[action] ${label}`, error);
    return { ok: false, error: toAppError(error) };
  }
}

function isSqliteError(error: unknown): boolean {
  const code = errorCode(error);
  return code === "ERR_SQLITE_ERROR" || code?.startsWith("SQLITE_") === true;
}

function errorCode(error: unknown): string | undefined {
  if (!error || typeof error !== "object" || !("code" in error)) return undefined;
  const code = (error as { code: unknown }).code;
  return typeof code === "string" ? code : undefined;
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
