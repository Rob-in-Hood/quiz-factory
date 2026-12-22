import {
  RUN_STAGES,
  RUN_STATUSES,
  type LlmProvider,
  type RunStage,
  type RunStatus,
} from "../consts";
import { recordGenerationRun } from "../db/repo";
import { errorMessage } from "../helpers";
import type { AiUsage } from "../types";

/** One stage with its run row: a success keeps the time it took, a failure keeps the reason. */
export async function runStage<T>(
  topicId: number,
  stage: RunStage,
  work: () => Promise<T>,
): Promise<T> {
  const startedAt = new Date().toISOString();

  try {
    const value = await work();
    writeRun(topicId, stage, RUN_STATUSES.ok, null, startedAt);
    return value;
  } catch (error) {
    writeRun(topicId, stage, RUN_STATUSES.failed, errorMessage(error), startedAt);
    throw error;
  }
}

type QuizRun = {
  topicId: number;
  quizId: number | null;
  status: RunStatus;
  provider: LlmProvider | null;
  error: string | null;
  usage: AiUsage | null;
  startedAt: string;
  finishedAt: string;
};

/** The row of one quiz of the questions stage: the provider, the tokens and the time it took. */
export function recordQuizRun(run: QuizRun): void {
  recordGenerationRun({ ...run, stage: RUN_STAGES.questions });
}

function writeRun(
  topicId: number,
  stage: RunStage,
  status: RunStatus,
  error: string | null,
  startedAt: string,
): void {
  recordGenerationRun({
    topicId,
    quizId: null,
    stage,
    status,
    provider: null,
    error,
    usage: null,
    startedAt,
    finishedAt: new Date().toISOString(),
  });
}
