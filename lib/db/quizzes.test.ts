import { describe, expect, it } from "vitest";
import {
  LLM_PROVIDERS,
  QUESTION_MECHANICS,
  QUIZ_SET_STATUSES,
  QUIZ_STRATEGIES,
} from "../consts";
import { saveTopicMedia, saveTopicSources } from "./materials";
import {
  createQuizSet,
  countQuestions,
  listQuestions,
  listQuizzes,
  listQuizSets,
  saveQuiz,
  setQuizSetStatus,
} from "./quizzes";
import {
  ARTICLE_SOURCE,
  COMMONS_SOURCE,
  FETCHED_AT,
  GALLERY_FILE,
  questionInput,
  topic,
  useTestDatabase,
} from "./test-support";
import { saveFeed } from "./topics";

useTestDatabase();

describe("quiz storage", () => {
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

  it("saves a quiz with its questions and options in the order they came in", () => {
    const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);
    const [article] = saveTopicSources(stored.id, [ARTICLE_SOURCE, COMMONS_SOURCE], FETCHED_AT);
    const [file] = saveTopicMedia(stored.id, [GALLERY_FILE], null);
    const set = createQuizSet(stored.id, LLM_PROVIDERS.rules, FETCHED_AT);

    const quiz = saveQuiz(set.id, {
      title: "Хардкор",
      strategy: QUIZ_STRATEGIES.mixed,
      mechanicMix: { multiple_choice: 1, guess_by_image: 1 },
      difficulty: 3,
      provider: LLM_PROVIDERS.rules,
      questions: [
        questionInput(article.id, { difficulty: 3 }),
        questionInput(article.id, {
          mechanic: QUESTION_MECHANICS.guessByImage,
          prompt: "Что это за тема?",
          mediaId: file.id,
          difficulty: 3,
        }),
      ],
    });

    expect(quiz).toMatchObject({
      setId: set.id,
      title: "Хардкор",
      strategy: QUIZ_STRATEGIES.mixed,
      mechanicMix: { multiple_choice: 1, guess_by_image: 1 },
      difficulty: 3,
      generationState: "generated",
      readiness: "draft",
      provider: "rules",
    });
    expect(listQuizzes(set.id)).toEqual([quiz]);

    const [first, second] = listQuestions(quiz.id);
    expect(first).toMatchObject({
      mechanic: QUESTION_MECHANICS.multipleChoice,
      prompt: "Заполните пропуск: …",
      explanation: "Цитата про год",
      sourceId: article.id,
      mediaId: null,
      difficulty: 3,
      origin: "generated",
      state: "generated",
      position: 0,
    });
    expect(first.options).toMatchObject([
      { text: "1952", isCorrect: true, position: 0 },
      { text: "1961", isCorrect: false, position: 1 },
    ]);
    expect(second).toMatchObject({
      mechanic: QUESTION_MECHANICS.guessByImage,
      mediaId: file.id,
      position: 1,
    });
    expect(second.options.filter((option) => option.isCorrect)).toHaveLength(1);
  });

  it("lists the quizzes of a set in the order they were built", () => {
    const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);
    const [article] = saveTopicSources(stored.id, [ARTICLE_SOURCE], FETCHED_AT);
    const set = createQuizSet(stored.id, LLM_PROVIDERS.rules, FETCHED_AT);

    const first = saveQuiz(set.id, {
      title: "Разминка",
      strategy: QUIZ_STRATEGIES.leadFacts,
      mechanicMix: { multiple_choice: 1 },
      difficulty: 1,
      provider: LLM_PROVIDERS.rules,
      questions: [questionInput(article.id)],
    });
    const second = saveQuiz(set.id, {
      title: "Хардкор",
      strategy: QUIZ_STRATEGIES.mixed,
      mechanicMix: { multiple_choice: 1 },
      difficulty: 3,
      provider: LLM_PROVIDERS.rules,
      questions: [questionInput(article.id)],
    });

    expect(listQuizzes(set.id).map((quiz) => quiz.id)).toEqual([first.id, second.id]);
  });

  it("lists the newest set first and keeps its provider", () => {
    const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);
    const first = createQuizSet(stored.id, LLM_PROVIDERS.rules, FETCHED_AT);
    const second = createQuizSet(stored.id, LLM_PROVIDERS.pollinations, FETCHED_AT);

    expect(listQuizSets(stored.id).map((set) => set.id)).toEqual([second.id, first.id]);
    expect(listQuizSets(stored.id)[0].provider).toBe(LLM_PROVIDERS.pollinations);
  });

  it("counts the questions of a quiz", () => {
    const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);
    const [article] = saveTopicSources(stored.id, [ARTICLE_SOURCE], FETCHED_AT);
    const set = createQuizSet(stored.id, LLM_PROVIDERS.rules, FETCHED_AT);

    const empty = saveQuiz(set.id, {
      title: "Пустая",
      strategy: QUIZ_STRATEGIES.leadFacts,
      mechanicMix: {},
      difficulty: 1,
      provider: LLM_PROVIDERS.rules,
      questions: [],
    });
    const filled = saveQuiz(set.id, {
      title: "Разминка",
      strategy: QUIZ_STRATEGIES.leadFacts,
      mechanicMix: { multiple_choice: 2 },
      difficulty: 1,
      provider: LLM_PROVIDERS.rules,
      questions: [questionInput(article.id), questionInput(article.id)],
    });

    expect(countQuestions(empty.id)).toBe(0);
    expect(countQuestions(filled.id)).toBe(2);
  });

  it("removes the sets, quizzes and questions with their topic", () => {
    const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);
    const [article] = saveTopicSources(stored.id, [ARTICLE_SOURCE], FETCHED_AT);
    const set = createQuizSet(stored.id, LLM_PROVIDERS.rules, FETCHED_AT);
    const quiz = saveQuiz(set.id, {
      title: "Разминка",
      strategy: QUIZ_STRATEGIES.leadFacts,
      mechanicMix: { multiple_choice: 1 },
      difficulty: 1,
      provider: LLM_PROVIDERS.rules,
      questions: [questionInput(article.id)],
    });

    saveFeed("ru.wikipedia", []);

    expect(listQuizSets(stored.id)).toEqual([]);
    expect(listQuizzes(set.id)).toEqual([]);
    expect(listQuestions(quiz.id)).toEqual([]);
  });
});
