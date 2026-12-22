import { describe, expect, it } from "vitest";
import {
  LLM_PROVIDERS,
  QUESTION_MECHANICS,
  QUIZ_READINESS,
  QUIZ_STRATEGIES,
} from "../consts";
import { saveTopicMedia, saveTopicSources } from "./materials";
import { listQuestions } from "./questions";
import { createQuizSet } from "./quiz-sets";
import { getQuiz, listQuizzes, saveQuiz, setQuizReadiness } from "./quizzes";
import {
  ARTICLE_SOURCE,
  COMMONS_SOURCE,
  FETCHED_AT,
  GALLERY_FILE,
  questionInput,
  seedQuiz,
  topic,
  useTestDatabase,
} from "./test-support";
import { saveFeed } from "./topics";

useTestDatabase();

describe("quiz storage", () => {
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

  it("reads a quiz by id", () => {
    const { quiz } = seedQuiz();

    expect(getQuiz(quiz.id)).toEqual(quiz);
    expect(getQuiz(999)).toBeUndefined();
  });

  it("marks a quiz ready and back to draft", () => {
    const { quiz } = seedQuiz();

    expect(setQuizReadiness(quiz.id, QUIZ_READINESS.ready).readiness).toBe("ready");
    expect(getQuiz(quiz.id)?.readiness).toBe("ready");
    expect(setQuizReadiness(quiz.id, QUIZ_READINESS.draft).readiness).toBe("draft");
    expect(() => setQuizReadiness(999, QUIZ_READINESS.ready)).toThrowError(/not found/);
  });
});
