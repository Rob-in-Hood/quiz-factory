import { describe, expect, it } from "vitest";
import { LLM_PROVIDERS, QUIZ_STRATEGIES, RUN_STAGES, RUN_STATUSES } from "../consts";
import { createQuizSet } from "../db/quiz-sets";
import { saveQuiz } from "../db/quizzes";
import { listGenerationRuns } from "../db/runs";
import { FETCHED_AT, questionInput, topicWithArticle, useTestDatabase } from "../db/test-support";
import { recordQuizRun, runStage } from "./run";

useTestDatabase();

describe("runStage", () => {
  it("writes the stage that finished and returns what the work gave", async () => {
    const { topicId } = topicWithArticle();

    const value = await runStage(topicId, RUN_STAGES.facts, async () => 42);

    expect(value).toBe(42);
    const [run] = listGenerationRuns(topicId);
    expect(run).toMatchObject({
      stage: RUN_STAGES.facts,
      status: RUN_STATUSES.ok,
      error: null,
      provider: null,
      quizId: null,
      usage: null,
    });
    expect(run.startedAt <= run.finishedAt).toBe(true);
  });

  it("writes the reason and rethrows when the stage fails", async () => {
    const { topicId } = topicWithArticle();

    await expect(
      runStage(topicId, RUN_STAGES.sources, async () => {
        throw new Error("offline");
      }),
    ).rejects.toThrow("offline");

    expect(listGenerationRuns(topicId)).toMatchObject([
      { stage: RUN_STAGES.sources, status: RUN_STATUSES.failed, error: "offline" },
    ]);
  });
});

describe("recordQuizRun", () => {
  it("writes the questions row of one quiz with its provider and usage", () => {
    const { topicId, sourceId } = topicWithArticle();
    const set = createQuizSet(topicId, LLM_PROVIDERS.pollinations, FETCHED_AT);
    const quiz = saveQuiz(set.id, {
      title: "Разминка",
      strategy: QUIZ_STRATEGIES.leadFacts,
      mechanicMix: { multiple_choice: 1 },
      difficulty: 1,
      provider: LLM_PROVIDERS.pollinations,
      questions: [questionInput(sourceId)],
    });

    recordQuizRun({
      topicId,
      quizId: quiz.id,
      status: RUN_STATUSES.ok,
      provider: LLM_PROVIDERS.pollinations,
      error: null,
      usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 },
      startedAt: FETCHED_AT,
      finishedAt: FETCHED_AT,
    });

    expect(listGenerationRuns(topicId)).toMatchObject([
      {
        quizId: quiz.id,
        stage: RUN_STAGES.questions,
        status: RUN_STATUSES.ok,
        provider: LLM_PROVIDERS.pollinations,
        usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 },
      },
    ]);
  });
});
