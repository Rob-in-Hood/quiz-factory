import {
  LLM_PROVIDERS,
  QUESTION_MECHANICS,
  type LlmProvider,
  type QuestionMechanic,
} from "../consts";
import { getDb } from "./client";

let transactionDepth = 0;

/**
 * Выполняет `work` в транзакции. Вложенные вызовы используют точки сохранения, поэтому
 * помощник может открыть свою транзакцию, не зная, открыл ли её уже вызывающий.
 */
export function transaction<T>(work: () => T): T {
  const db = getDb();
  const savepoint = `qf_${transactionDepth}`;
  const nested = transactionDepth > 0;

  db.exec(nested ? `SAVEPOINT ${savepoint}` : "BEGIN");
  transactionDepth += 1;
  try {
    const result = work();
    db.exec(nested ? `RELEASE ${savepoint}` : "COMMIT");
    return result;
  } catch (error) {
    if (nested) {
      db.exec(`ROLLBACK TO ${savepoint}`);
      db.exec(`RELEASE ${savepoint}`);
    } else {
      db.exec("ROLLBACK");
    }
    throw error;
  } finally {
    transactionDepth -= 1;
  }
}

export function requireRow(row: unknown, message: string): Record<string, unknown> {
  if (!row) throw new Error(message);
  return row as Record<string, unknown>;
}

export function asText(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "bigint") return String(value);
  throw new TypeError(`Expected a text column, received ${typeof value}`);
}

export function asNullableText(value: unknown): string | null {
  return value === null || value === undefined ? null : asText(value);
}

export function asNumber(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  throw new TypeError(`Expected a numeric column, received ${typeof value}`);
}

export function asNullableNumber(value: unknown): number | null {
  return value === null || value === undefined ? null : asNumber(value);
}

/** Столбец провайдера обязателен у наборов и викторин и необязателен у строки запуска. */
export function asProvider(value: unknown): LlmProvider {
  const provider = asText(value);
  if (provider !== LLM_PROVIDERS.pollinations && provider !== LLM_PROVIDERS.rules) {
    throw new TypeError(`Unknown provider: ${provider}`);
  }
  return provider;
}

/** У столбца механики и ключей `mechanic_mix` один и тот же список значений. */
export function asQuestionMechanic(value: unknown): QuestionMechanic {
  const mechanic = asText(value);
  if (
    mechanic !== QUESTION_MECHANICS.multipleChoice &&
    mechanic !== QUESTION_MECHANICS.guessByImage &&
    mechanic !== QUESTION_MECHANICS.trueOrMyth
  ) {
    throw new TypeError(`Unknown mechanic: ${mechanic}`);
  }
  return mechanic;
}
