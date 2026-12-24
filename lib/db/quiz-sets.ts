import { QUIZ_SET_STATUSES, type LlmProvider, type QuizSetStatus } from "../consts";
import { getDb } from "./client";
import { asNumber, asProvider, asText, requireRow } from "./sql";

const QUIZ_SET_COLUMNS = "id, topic_id, provider, status, created_at";

/** Один сгенерированный набор из пяти викторин: кто его написал и чем кончился запуск. */
export type QuizSet = {
  id: number;
  topicId: number;
  provider: LlmProvider;
  status: QuizSetStatus;
  createdAt: string;
};

/** Набор начинается как pending, поэтому идущий запуск виден рядом с завершёнными. */
export function createQuizSet(topicId: number, provider: LlmProvider, createdAt: string): QuizSet {
  const row = getDb()
    .prepare(
      `INSERT INTO quiz_sets (topic_id, provider, status, created_at)
       VALUES (?, ?, ?, ?)
       RETURNING ${QUIZ_SET_COLUMNS}`,
    )
    .get(topicId, provider, QUIZ_SET_STATUSES.pending, createdAt);
  return mapQuizSet(requireRow(row, `Quiz set was not saved for topic ${topicId}`));
}

export function setQuizSetStatus(id: number, status: QuizSetStatus): void {
  getDb().prepare("UPDATE quiz_sets SET status = ? WHERE id = ?").run(status, id);
}

/** Сначала новые наборы: страница темы показывает последний запуск сверху. */
export function listQuizSets(topicId: number): QuizSet[] {
  return getDb()
    .prepare(`SELECT ${QUIZ_SET_COLUMNS} FROM quiz_sets WHERE topic_id = ? ORDER BY id DESC`)
    .all(topicId)
    .map(mapQuizSet);
}

export function getQuizSet(id: number): QuizSet | undefined {
  const row = getDb().prepare(`SELECT ${QUIZ_SET_COLUMNS} FROM quiz_sets WHERE id = ?`).get(id);
  return row ? mapQuizSet(row) : undefined;
}

function mapQuizSet(row: Record<string, unknown>): QuizSet {
  return {
    id: asNumber(row.id),
    topicId: asNumber(row.topic_id),
    provider: asProvider(row.provider),
    status: asQuizSetStatus(row.status),
    createdAt: asText(row.created_at),
  };
}

function asQuizSetStatus(value: unknown): QuizSetStatus {
  const status = asText(value);
  if (
    status !== QUIZ_SET_STATUSES.pending &&
    status !== QUIZ_SET_STATUSES.ready &&
    status !== QUIZ_SET_STATUSES.failed
  ) {
    throw new TypeError(`Unknown quiz set status: ${status}`);
  }
  return status;
}
