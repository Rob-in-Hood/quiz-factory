import { describe, expect, it } from "vitest";
import {
  LLM_PROVIDERS,
  QUIZ_READINESS,
  QUIZ_SET_STATUSES,
  QUIZ_STRATEGIES,
  RUN_STAGES,
  RUN_STATUSES,
  type RunStage,
} from "./consts";
import {
  createQuizSet,
  recordGenerationRun,
  saveFeed,
  saveQuiz,
  saveTopicSources,
  setQuizSetStatus,
} from "./db/repo";
import {
  ARTICLE_SOURCE,
  FETCHED_AT,
  questionInput,
  topic,
  useTestDatabase,
} from "./db/test-support";
import { loadTopicQuizzes } from "./topic-quizzes";

useTestDatabase();

function seedTopic(): { topicId: number; sourceId: number } {
  const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);
  const [article] = saveTopicSources(stored.id, [ARTICLE_SOURCE], FETCHED_AT);
  return { topicId: stored.id, sourceId: article.id };
}

function seedQuiz(setId: number, sourceId: number, title: string, questionCount: number) {
  return saveQuiz(setId, {
    title,
    strategy: QUIZ_STRATEGIES.leadFacts,
    mechanicMix: { multiple_choice: questionCount },
    difficulty: 1,
    provider: LLM_PROVIDERS.rules,
    questions: Array.from({ length: questionCount }, () => questionInput(sourceId)),
  });
}

function recordFailedStage(topicId: number, stage: RunStage, error: string): void {
  recordGenerationRun({
    topicId,
    quizId: null,
    stage,
    status: RUN_STATUSES.failed,
    provider: null,
    error,
    usage: null,
    startedAt: FETCHED_AT,
    finishedAt: FETCHED_AT,
  });
}

describe("loadTopicQuizzes", () => {
  it("lists the newest set first with its quizzes and question counts", () => {
    const { topicId, sourceId } = seedTopic();
    const older = createQuizSet(topicId, LLM_PROVIDERS.pollinations, FETCHED_AT);
    const newer = createQuizSet(topicId, LLM_PROVIDERS.rules, FETCHED_AT);
    seedQuiz(older.id, sourceId, "Разминка", 2);
    const hard = seedQuiz(newer.id, sourceId, "Хардкор", 3);
    setQuizSetStatus(newer.id, QUIZ_SET_STATUSES.ready);

    const sets = loadTopicQuizzes(topicId);

    expect(sets.map((set) => set.id)).toEqual([newer.id, older.id]);
    expect(sets[0]).toMatchObject({
      provider: LLM_PROVIDERS.rules,
      status: QUIZ_SET_STATUSES.ready,
      createdAt: FETCHED_AT,
      failedStage: null,
    });
    expect(sets[0].quizzes).toEqual([
      {
        id: hard.id,
        title: "Хардкор",
        strategy: QUIZ_STRATEGIES.leadFacts,
        difficulty: 1,
        provider: LLM_PROVIDERS.rules,
        generationState: "generated",
        readiness: QUIZ_READINESS.draft,
        questionCount: 3,
      },
    ]);
    expect(sets[1].quizzes.map((quiz) => quiz.questionCount)).toEqual([2]);
  });

  it("names the stage that stopped the newest failed set", () => {
    const { topicId, sourceId } = seedTopic();
    const set = createQuizSet(topicId, LLM_PROVIDERS.rules, FETCHED_AT);
    setQuizSetStatus(set.id, QUIZ_SET_STATUSES.failed);
    const saved = seedQuiz(set.id, sourceId, "Что это за тема?", 1);
    recordFailedStage(topicId, RUN_STAGES.questions, `no_questions: ${QUIZ_STRATEGIES.leadFacts}`);

    const [view] = loadTopicQuizzes(topicId);

    expect(view.failedStage).toBe(RUN_STAGES.questions);
    expect(view.quizzes.map((quiz) => quiz.id)).toEqual([saved.id]);
  });

  it("leaves an older failed set without a stage, because a run row names the topic", () => {
    const { topicId } = seedTopic();
    const older = createQuizSet(topicId, LLM_PROVIDERS.rules, FETCHED_AT);
    setQuizSetStatus(older.id, QUIZ_SET_STATUSES.failed);
    recordFailedStage(topicId, RUN_STAGES.facts, "Generation failed: short_text (facts)");

    const newer = createQuizSet(topicId, LLM_PROVIDERS.rules, FETCHED_AT);
    setQuizSetStatus(newer.id, QUIZ_SET_STATUSES.ready);

    const sets = loadTopicQuizzes(topicId);

    expect(sets.map((set) => set.id)).toEqual([newer.id, older.id]);
    expect(sets[0].failedStage).toBeNull();
    expect(sets[1].failedStage).toBeNull();
  });

  it("keeps the failed stage of a failed newest set after an earlier ready one", () => {
    const { topicId } = seedTopic();
    const ready = createQuizSet(topicId, LLM_PROVIDERS.rules, FETCHED_AT);
    setQuizSetStatus(ready.id, QUIZ_SET_STATUSES.ready);
    const failed = createQuizSet(topicId, LLM_PROVIDERS.rules, FETCHED_AT);
    setQuizSetStatus(failed.id, QUIZ_SET_STATUSES.failed);
    recordFailedStage(topicId, RUN_STAGES.media, "Generation failed: media_missing (media)");

    const sets = loadTopicQuizzes(topicId);

    expect(sets[0].failedStage).toBe(RUN_STAGES.media);
    expect(sets[1].failedStage).toBeNull();
  });

  it("returns an empty list for a topic without sets", () => {
    const { topicId } = seedTopic();

    expect(loadTopicQuizzes(topicId)).toEqual([]);
    expect(loadTopicQuizzes(999)).toEqual([]);
  });
});
