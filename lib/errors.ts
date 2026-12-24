import { z } from "zod";
import {
  ERROR_KINDS,
  FIXTURE_ERROR_REASONS,
  GENERATION_ERROR_REASONS,
  RUN_STAGES,
  WIKIMEDIA_ERROR_KINDS,
} from "./consts";
import { QuizReadinessError } from "./editor";
import { GenerationError } from "./generate/error";
import { errorMessage } from "./helpers";
import { FixtureError } from "./sources/fixtures";
import { WikimediaError } from "./sources/wikimedia";
import type { ActionResult, AppError } from "./types";

/** Полное отображение: любая ошибка превращается в сообщение, по которому человек понимает, что делать. */
export function toAppError(error: unknown): AppError {
  if (error instanceof QuizReadinessError) return fromReadiness();
  if (error instanceof GenerationError) return fromGeneration(error);
  if (error instanceof FixtureError) return fromFixture(error);
  if (error instanceof WikimediaError) return fromWikimedia(error);
  if (isSqliteError(error)) return fromSqlite(error);
  if (error instanceof z.ZodError) return fromValidation();
  if (errorCode(error) === "UNAUTHORIZED") return fromAuth();
  return fromUnknown();
}

function fromWikimedia(error: WikimediaError): AppError {
  if (error.cause instanceof FixtureError) return fromFixture(error.cause);

  switch (error.kind) {
    case WIKIMEDIA_ERROR_KINDS.timeout:
      return {
        kind: ERROR_KINDS.timeout,
        title: "Источник не ответил",
        message: "Википедия не ответила вовремя. Проверьте интернет и попробуйте снова.",
        retryable: true,
        stage: RUN_STAGES.sources,
      };
    case WIKIMEDIA_ERROR_KINDS.network:
      return {
        kind: ERROR_KINDS.network,
        title: "Нет связи с источником",
        message: "Не удалось получить данные из Википедии. Проверьте подключение и попробуйте снова.",
        retryable: true,
        stage: RUN_STAGES.sources,
      };
    case WIKIMEDIA_ERROR_KINDS.http:
      return fromStatus(error);
    case WIKIMEDIA_ERROR_KINDS.schema:
      return {
        kind: ERROR_KINDS.unknown,
        title: "Неожиданный ответ источника",
        message: "Википедия вернула данные в незнакомом формате. Подробности записаны в консоль.",
        retryable: false,
        stage: RUN_STAGES.sources,
      };
    case WIKIMEDIA_ERROR_KINDS.cache:
      return {
        kind: ERROR_KINDS.storage,
        title: "Проблема с локальным кэшем",
        message: "Не удалось прочитать или сохранить кэш. Если это повторяется, запустите pnpm reset.",
        retryable: false,
        stage: RUN_STAGES.sources,
      };
    case WIKIMEDIA_ERROR_KINDS.missing:
      return {
        kind: ERROR_KINDS.notFound,
        title: "Ничего не найдено",
        message: "Такой статьи или рейтинга пока нет.",
        retryable: error.retryable,
        stage: RUN_STAGES.sources,
      };
    case WIKIMEDIA_ERROR_KINDS.config:
      return {
        kind: ERROR_KINDS.config,
        title: "Ошибка в настройках",
        message: "Проект Википедии не распознан. Проверьте WIKI_PROJECT в .env.local.",
        retryable: false,
      };
  }
}

function fromFixture(error: FixtureError): AppError {
  switch (error.reason) {
    case FIXTURE_ERROR_REASONS.config:
      return {
        kind: ERROR_KINDS.config,
        title: "Ошибка в настройках",
        message: "Проверьте DATA_MODE в .env.local: допустимы live и fixtures.",
        retryable: false,
      };
    case FIXTURE_ERROR_REASONS.file:
      return {
        kind: ERROR_KINDS.config,
        title: "Снимок фикстур не найден",
        message:
          "В data/fixtures нет файла для выбранного проекта. Запустите pnpm fixtures после живого запуска или переключите DATA_MODE=live.",
        retryable: false,
      };
    case FIXTURE_ERROR_REASONS.missing:
      return {
        kind: ERROR_KINDS.config,
        title: "В снимке фикстур нет данных",
        message:
          "Снимок не содержит ответа для этой страницы или темы. Пересоберите его командой pnpm fixtures или переключите DATA_MODE=live.",
        retryable: false,
      };
    case FIXTURE_ERROR_REASONS.schema:
      return {
        kind: ERROR_KINDS.config,
        title: "Снимок фикстур повреждён",
        message:
          "Файл в data/fixtures не совпадает с ожидаемым форматом. Пересоберите его командой pnpm fixtures.",
        retryable: false,
      };
  }
}

function fromReadiness(): AppError {
  return {
    kind: ERROR_KINDS.validation,
    title: "Викторина пока не готова к публикации",
    message:
      "Проверьте требования: не меньше трёх вопросов, у каждого вопроса есть источник и ровно один верный ответ.",
    retryable: false,
  };
}

function fromGeneration(error: GenerationError): AppError {
  const stage = error.stage ?? undefined;

  switch (error.reason) {
    case GENERATION_ERROR_REASONS.provider:
      return {
        kind: ERROR_KINDS.config,
        title: "Ошибка в настройках",
        message:
          "Провайдер генерации не распознан. Проверьте LLM_PROVIDER в .env.local: допустимы pollinations и rules.",
        retryable: false,
      };
    case GENERATION_ERROR_REASONS.topicMissing:
      return {
        kind: ERROR_KINDS.notFound,
        title: "Тема не найдена",
        message:
          "Возможно, лента обновилась и тема ушла из списка. Вернитесь к ленте и выберите другую.",
        retryable: false,
      };
    case GENERATION_ERROR_REASONS.noArticle:
      return {
        kind: ERROR_KINDS.storage,
        title: "Нет статьи для вопросов",
        message: "У темы не сохранилась статья Википедии. Обновите страницу и попробуйте снова.",
        retryable: true,
        stage,
      };
    case GENERATION_ERROR_REASONS.shortText:
      return {
        kind: ERROR_KINDS.validation,
        title: "Мало материала для вопросов",
        message:
          "В статье меньше 800 знаков текста, вопросов из неё не собрать. Выберите другую тему в ленте.",
        retryable: false,
        stage,
      };
    case GENERATION_ERROR_REASONS.noFacts:
      return {
        kind: ERROR_KINDS.validation,
        title: "Мало материала для вопросов",
        message:
          "В статье не нашлось предложений, из которых можно собрать вопросы. Выберите другую тему в ленте.",
        retryable: false,
        stage,
      };
    case GENERATION_ERROR_REASONS.noQuestions:
      return {
        kind: ERROR_KINDS.validation,
        title: "Не удалось собрать вопросы",
        message: `${error.subject === null ? "Квиз" : `Квиз «${error.subject}»`} остался пустым: в материале не хватило фактов или файлов. Попробуйте ещё раз или выберите другую тему.`,
        retryable: true,
        stage,
      };
    case GENERATION_ERROR_REASONS.mediaMissing:
      return {
        kind: ERROR_KINDS.validation,
        title: "У вопроса нет файла из галереи",
        message:
          "Вопрос ссылается на файл, которого нет в галерее темы. Обновите страницу и попробуйте снова.",
        retryable: true,
        stage,
      };
  }
}

function fromStatus(error: WikimediaError): AppError {
  if (error.status === 429) {
    const seconds = error.retryAfterMs ? Math.ceil(error.retryAfterMs / 1000) : 60;
    return {
      kind: ERROR_KINDS.network,
      title: "Слишком много запросов",
      message: `Википедия просит подождать ${seconds} с перед следующей попыткой.`,
      retryable: true,
      stage: RUN_STAGES.sources,
    };
  }

  if (error.status === 404) {
    return {
      kind: ERROR_KINDS.notFound,
      title: "Источник не нашёл данные",
      message: "Википедия не знает такой страницы или ещё не опубликовала данные.",
      retryable: error.retryable,
      stage: RUN_STAGES.sources,
    };
  }

  if (error.status !== undefined && error.status >= 500) {
    return {
      kind: ERROR_KINDS.network,
      title: "Источник временно недоступен",
      message: "Википедия отвечает ошибкой. Нажмите «Повторить» — обычно помогает.",
      retryable: error.retryable,
      stage: RUN_STAGES.sources,
    };
  }

  return {
    kind: ERROR_KINDS.network,
    title: "Источник отказал в запросе",
    message: "Википедия не приняла запрос. Подробности записаны в консоль.",
    retryable: error.retryable,
    stage: RUN_STAGES.sources,
  };
}

function fromSqlite(error: unknown): AppError {
  if (errorMessage(error).includes("UNIQUE constraint")) {
    return {
      kind: ERROR_KINDS.conflict,
      title: "Такая запись уже есть",
      message: "Эти данные уже сохранены. Обновите страницу, чтобы увидеть актуальное состояние.",
      retryable: false,
    };
  }

  return {
    kind: ERROR_KINDS.storage,
    title: "Проблема с базой данных",
    message: "Данные не потеряны. Повторите действие, а если ошибка останется — запустите pnpm reset.",
    retryable: true,
  };
}

function fromValidation(): AppError {
  return {
    kind: ERROR_KINDS.validation,
    title: "Проверьте поля",
    message: "Часть данных заполнена неверно. Исправьте и повторите.",
    retryable: false,
  };
}

function fromAuth(): AppError {
  return {
    kind: ERROR_KINDS.auth,
    title: "Нужно войти снова",
    message: "Сессия истекла. Войдите, чтобы продолжить.",
    retryable: false,
  };
}

function fromUnknown(): AppError {
  return {
    kind: ERROR_KINDS.unknown,
    title: "Что-то пошло не так",
    message: "Мы записали подробности в консоль. Попробуйте ещё раз.",
    retryable: true,
  };
}

/** Через эту функцию проходят действия и загрузка страниц: исходная ошибка пишется в лог, вызывающий получает сообщение. */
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
