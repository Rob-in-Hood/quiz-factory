import { describe, expect, it } from "vitest";
import { LLM_PROVIDERS, QUIZ_SET_STATUSES } from "../consts";
import { listQuestions } from "./questions";
import { createQuizSet, getQuizSet, listQuizSets, setQuizSetStatus } from "./quiz-sets";
import { listQuizzes } from "./quizzes";
import { FETCHED_AT, seedQuiz, topic, useTestDatabase } from "./test-support";
import { saveFeed } from "./topics";

useTestDatabase();

describe("quiz set storage", () => {
  it("creates a set pending and moves it to ready or failed", () => {
    const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);

    const set = createQuizSet(stored.id, LLM_PROVIDERS.rules, FETCHED_AT);

    expect(set).toMatchObject({
      topicId: stored.id,
      provider: "rules",
      status: "pending",
      createdAt: FETCHED_AT,
    });
    expect(listQuizSets(stored.id)).toEqual([set]);

    setQuizSetStatus(set.id, QUIZ_SET_STATUSES.ready);
    expect(listQuizSets(stored.id)[0].status).toBe("ready");

    setQuizSetStatus(set.id, QUIZ_SET_STATUSES.failed);
    expect(listQuizSets(stored.id)[0].status).toBe("failed");
  });

  it("lists the newest set first and keeps its provider", () => {
    const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);
    const first = createQuizSet(stored.id, LLM_PROVIDERS.rules, FETCHED_AT);
    const second = createQuizSet(stored.id, LLM_PROVIDERS.pollinations, FETCHED_AT);

    expect(listQuizSets(stored.id).map((set) => set.id)).toEqual([second.id, first.id]);
    expect(listQuizSets(stored.id)[0].provider).toBe(LLM_PROVIDERS.pollinations);
  });

  it("reads a set by id", () => {
    const { set } = seedQuiz();

    expect(getQuizSet(set.id)).toEqual(set);
    expect(getQuizSet(999)).toBeUndefined();
  });

  it("removes the sets, quizzes and questions with their topic", () => {
    const { set, quiz } = seedQuiz();
    expect(listQuestions(quiz.id)).toHaveLength(1);

    saveFeed("ru.wikipedia", []);

    expect(listQuizSets(set.topicId)).toEqual([]);
    expect(listQuizzes(set.id)).toEqual([]);
    expect(listQuestions(quiz.id)).toEqual([]);
  });
});
