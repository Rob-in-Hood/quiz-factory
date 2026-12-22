import { describe, expect, it } from "vitest";
import {
  LLM_PROVIDERS,
  QUESTION_MECHANICS,
  QUIZ_READINESS,
  QUIZ_STRATEGIES,
  QUIZ_VALIDATION_ISSUES,
} from "./consts";
import {
  createQuizSet,
  saveFeed,
  saveQuiz,
  saveTopicMedia,
  saveTopicSources,
} from "./db/repo";
import {
  ARTICLE_SOURCE,
  COMMONS_SOURCE,
  FETCHED_AT,
  GALLERY_FILE,
  questionInput,
  topic,
  useTestDatabase,
} from "./db/test-support";
import { loadEditorQuiz } from "./editor-quiz";

useTestDatabase();

function seedQuiz(questionCount: number) {
  const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);
  const [article] = saveTopicSources(stored.id, [ARTICLE_SOURCE, COMMONS_SOURCE], FETCHED_AT);
  const [file] = saveTopicMedia(stored.id, [GALLERY_FILE], null);
  const set = createQuizSet(stored.id, LLM_PROVIDERS.rules, FETCHED_AT);
  const quiz = saveQuiz(set.id, {
    title: "Хардкор",
    strategy: QUIZ_STRATEGIES.mixed,
    mechanicMix: { multiple_choice: 2, guess_by_image: 1 },
    difficulty: 3,
    provider: LLM_PROVIDERS.rules,
    questions: Array.from({ length: questionCount }, (_, index) =>
      questionInput(article.id, index === questionCount - 1
        ? { mechanic: QUESTION_MECHANICS.guessByImage, prompt: "Что это за тема?", mediaId: file.id }
        : {}),
    ),
  });

  return { topicId: stored.id, sourceId: article.id, fileId: file.id, quiz };
}

describe("loadEditorQuiz", () => {
  it("loads the quiz with its topic, source quote, media and checks", () => {
    const { topicId, sourceId, fileId, quiz } = seedQuiz(3);

    const view = loadEditorQuiz(quiz.id);

    expect(view).not.toBeNull();
    expect(view?.quiz).toEqual({
      id: quiz.id,
      title: "Хардкор",
      strategy: QUIZ_STRATEGIES.mixed,
      difficulty: 3,
      provider: LLM_PROVIDERS.rules,
      generationState: "generated",
      readiness: QUIZ_READINESS.draft,
    });
    expect(view?.topic).toEqual({ id: topicId, title: "Тема" });
    expect(view?.issues).toEqual([]);
    expect(view?.questions).toHaveLength(3);
    expect(view?.questions[0]).toMatchObject({
      prompt: "Заполните пропуск: …",
      quote: "Цитата про год",
      sourceId,
      source: { id: sourceId, title: "Тема", url: "https://ru.wikipedia.org/wiki/Тема" },
      media: null,
      state: "generated",
      origin: "generated",
      options: [
        { text: "1952", isCorrect: true },
        { text: "1961", isCorrect: false },
      ],
    });
    expect(view?.questions[2]).toMatchObject({
      mechanic: QUESTION_MECHANICS.guessByImage,
      media: {
        id: fileId,
        filePageUrl: GALLERY_FILE.filePageUrl,
        thumbUrl: GALLERY_FILE.thumbUrl,
      },
    });
  });

  it("reports a quiz with fewer than three questions as not ready", () => {
    const { quiz } = seedQuiz(2);

    expect(loadEditorQuiz(quiz.id)?.issues).toEqual([
      { code: QUIZ_VALIDATION_ISSUES.fewQuestions },
    ]);
  });

  it("returns null for a quiz that does not exist", () => {
    expect(loadEditorQuiz(999)).toBeNull();
  });
});
