import {
  RUN_STAGES,
  RUN_STATUSES,
  type LlmProvider,
  type RunStage,
  type RunStatus,
} from "../consts";
import type { AiUsage } from "../types";
import { getDb } from "./client";
import { asNullableNumber, asNullableText, asNumber, asProvider, asText, requireRow } from "./sql";

const RUN_COLUMNS =
  "id, topic_id, quiz_id, stage, status, provider, error, usage_json, started_at, finished_at";

/** Один этап запуска, как он прошёл; упавший этап хранит причину, которую называет экран. */
export type GenerationRun = {
  id: number;
  topicId: number;
  quizId: number | null;
  stage: RunStage;
  status: RunStatus;
  provider: LlmProvider | null;
  error: string | null;
  usage: AiUsage | null;
  startedAt: string;
  finishedAt: string;
};

export type GenerationRunInput = Omit<GenerationRun, "id">;

export function recordGenerationRun(run: GenerationRunInput): GenerationRun {
  const row = getDb()
    .prepare(
      `INSERT INTO generation_runs
         (topic_id, quiz_id, stage, status, provider, error, usage_json, started_at, finished_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING ${RUN_COLUMNS}`,
    )
    .get(
      run.topicId,
      run.quizId,
      run.stage,
      run.status,
      run.provider,
      run.error,
      run.usage === null ? null : JSON.stringify(run.usage),
      run.startedAt,
      run.finishedAt,
    );
  return mapRun(requireRow(row, `Generation run was not saved: ${run.stage}`));
}

/** Сначала новые запуски: страница темы показывает, что сделала последняя попытка. */
export function listGenerationRuns(topicId: number): GenerationRun[] {
  return getDb()
    .prepare(`SELECT ${RUN_COLUMNS} FROM generation_runs WHERE topic_id = ? ORDER BY id DESC`)
    .all(topicId)
    .map(mapRun);
}

function mapRun(row: Record<string, unknown>): GenerationRun {
  const provider = asNullableText(row.provider);
  return {
    id: asNumber(row.id),
    topicId: asNumber(row.topic_id),
    quizId: asNullableNumber(row.quiz_id),
    stage: asRunStage(row.stage),
    status: asRunStatus(row.status),
    provider: provider === null ? null : asProvider(provider),
    error: asNullableText(row.error),
    usage: asUsage(row.usage_json),
    startedAt: asText(row.started_at),
    finishedAt: asText(row.finished_at),
  };
}

function asUsage(value: unknown): AiUsage | null {
  if (value === null || value === undefined) return null;
  const parsed: unknown = JSON.parse(asText(value));
  if (typeof parsed !== "object" || parsed === null) {
    throw new TypeError("usage_json must hold a JSON object");
  }
  const usage = parsed as Record<string, unknown>;
  return {
    promptTokens: asNumber(usage.promptTokens),
    completionTokens: asNumber(usage.completionTokens),
    totalTokens: asNumber(usage.totalTokens),
  };
}

function asRunStage(value: unknown): RunStage {
  const stage = asText(value);
  if (
    stage !== RUN_STAGES.sources &&
    stage !== RUN_STAGES.facts &&
    stage !== RUN_STAGES.questions &&
    stage !== RUN_STAGES.media
  ) {
    throw new TypeError(`Unknown run stage: ${stage}`);
  }
  return stage;
}

function asRunStatus(value: unknown): RunStatus {
  const status = asText(value);
  if (status !== RUN_STATUSES.ok && status !== RUN_STATUSES.failed) {
    throw new TypeError(`Unknown run status: ${status}`);
  }
  return status;
}
