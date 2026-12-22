import { describe, expect, it } from "vitest";
import { LLM_PROVIDERS, QUIZ_STRATEGIES, RUN_STAGES, RUN_STATUSES } from "../consts";
import { createQuizSet } from "./quiz-sets";
import { saveQuiz } from "./quizzes";
import { listGenerationRuns, recordGenerationRun } from "./runs";
import {
  FETCHED_AT,
  questionInput,
  topic,
  topicWithArticle,
  useTestDatabase,
} from "./test-support";
import { saveFeed } from "./topics";

useTestDatabase();

describe("generation runs", () => {
  it("keeps the provider, the usage and the reason of a run row", () => {
    const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);

    const ok = recordGenerationRun({
      topicId: stored.id,
      quizId: null,
      stage: RUN_STAGES.facts,
      status: RUN_STATUSES.ok,
      provider: LLM_PROVIDERS.pollinations,
      error: null,
      usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 },
      startedAt: FETCHED_AT,
      finishedAt: FETCHED_AT,
    });
    const failed = recordGenerationRun({
      topicId: stored.id,
      quizId: null,
      stage: RUN_STAGES.questions,
      status: RUN_STATUSES.failed,
      provider: null,
      error: "no_questions: lead_facts",
      usage: null,
      startedAt: FETCHED_AT,
      finishedAt: FETCHED_AT,
    });

    expect(ok).toMatchObject({
      stage: RUN_STAGES.facts,
      status: RUN_STATUSES.ok,
      usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 },
    });
    expect(listGenerationRuns(stored.id)).toMatchObject([
      { id: failed.id, stage: "questions", status: "failed", error: "no_questions: lead_facts" },
      { id: ok.id, stage: "facts", status: "ok", provider: "pollinations" },
    ]);
  });

  it("links a run row to the quiz it went through", () => {
    const { topicId, sourceId } = topicWithArticle();
    const set = createQuizSet(topicId, LLM_PROVIDERS.rules, FETCHED_AT);
    const quiz = saveQuiz(set.id, {
      title: "Разминка",
      strategy: QUIZ_STRATEGIES.leadFacts,
      mechanicMix: { multiple_choice: 1 },
      difficulty: 1,
      provider: LLM_PROVIDERS.rules,
      questions: [questionInput(sourceId)],
    });

    recordGenerationRun({
      topicId,
      quizId: quiz.id,
      stage: RUN_STAGES.questions,
      status: RUN_STATUSES.ok,
      provider: LLM_PROVIDERS.rules,
      error: null,
      usage: null,
      startedAt: FETCHED_AT,
      finishedAt: FETCHED_AT,
    });

    expect(listGenerationRuns(topicId)).toMatchObject([
      {
        quizId: quiz.id,
        stage: RUN_STAGES.questions,
        provider: LLM_PROVIDERS.rules,
        usage: null,
      },
    ]);
  });

  it("removes the run rows with their topic", () => {
    const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);
    recordGenerationRun({
      topicId: stored.id,
      quizId: null,
      stage: RUN_STAGES.sources,
      status: RUN_STATUSES.ok,
      provider: null,
      error: null,
      usage: null,
      startedAt: FETCHED_AT,
      finishedAt: FETCHED_AT,
    });

    saveFeed("ru.wikipedia", []);

    expect(listGenerationRuns(stored.id)).toEqual([]);
  });
});
