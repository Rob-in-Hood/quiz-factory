import { describe, expect, it } from "vitest";
import { ADAPTATION_SCOPES, LLM_PROVIDERS, QUESTION_MECHANICS, QUIZ_STRATEGIES } from "./consts";
import { getDb } from "./db/client";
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
import { loadPlayerQuiz } from "./player-quiz";

useTestDatabase();

function seedQuiz(questionCount: number) {
  const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);
  const [article] = saveTopicSources(stored.id, [ARTICLE_SOURCE, COMMONS_SOURCE], FETCHED_AT);
  const [file] = saveTopicMedia(stored.id, [GALLERY_FILE], null);
  const set = createQuizSet(stored.id, LLM_PROVIDERS.rules, FETCHED_AT);
  const quiz = saveQuiz(set.id, {
    title: "Хардкор",
    strategy: QUIZ_STRATEGIES.mixed,
    mechanicMix: { multiple_choice: questionCount - 1, guess_by_image: 1 },
    difficulty: 3,
    provider: LLM_PROVIDERS.rules,
    questions: Array.from({ length: questionCount }, (_, index) =>
      questionInput(
        article.id,
        index === questionCount - 1
          ? {
              mechanic: QUESTION_MECHANICS.guessByImage,
              prompt: "Что это за тема?",
              mediaId: file.id,
            }
          : { prompt: `Вопрос ${index + 1}` },
      ),
    ),
  });

  return { topicId: stored.id, quiz };
}

describe("loadPlayerQuiz", () => {
  it("loads the quiz with its topic, questions in order, options and sources", () => {
    const { topicId, quiz } = seedQuiz(3);

    const view = loadPlayerQuiz(quiz.id);

    expect(view).not.toBeNull();
    expect(view?.quiz).toEqual({
      id: quiz.id,
      title: "Хардкор",
      difficulty: 3,
      strategy: QUIZ_STRATEGIES.mixed,
    });
    expect(view?.topic).toEqual({ id: topicId, title: "Тема" });
    expect(view?.adaptation).toEqual({
      abilityStart: 2,
      stepUp: 1,
      stepDown: -1,
      difficultyBias: 0,
    });
    expect(view?.questions.map((question) => question.prompt)).toEqual([
      "Вопрос 1",
      "Вопрос 2",
      "Что это за тема?",
    ]);

    expect(view?.questions[0]).toMatchObject({
      prompt: "Вопрос 1",
      quote: "Цитата про год",
      difficulty: 2,
      source: { title: "Тема", url: "https://ru.wikipedia.org/wiki/Тема" },
      media: null,
      options: [
        { text: "1952", isCorrect: true },
        { text: "1961", isCorrect: false },
      ],
    });
    expect(view?.questions[0]?.options).toHaveLength(2);

    expect(view?.questions[2]).toMatchObject({
      media: {
        filePageUrl: GALLERY_FILE.filePageUrl,
        thumbUrl: GALLERY_FILE.thumbUrl,
        caption: GALLERY_FILE.caption,
        author: GALLERY_FILE.author,
        license: GALLERY_FILE.license,
      },
    });
  });

  it("keeps a question readable after its source row is gone", () => {
    const { topicId, quiz } = seedQuiz(1);
    saveTopicSources(topicId, [], FETCHED_AT);

    const question = loadPlayerQuiz(quiz.id)?.questions[0];

    expect(question?.source).toBeNull();
    expect(question?.quote).toBe("Цитата про год");
  });

  it("returns a question without media when its file left the gallery", () => {
    const { topicId, quiz } = seedQuiz(1);
    saveTopicMedia(topicId, [], null);

    expect(loadPlayerQuiz(quiz.id)?.questions[0]?.media).toBeNull();
  });

  it("carries the player-loop parameters stored in adaptation_state", () => {
    const { quiz } = seedQuiz(1);
    getDb()
      .prepare("INSERT INTO adaptation_state (key, scope, value_json, updated_at) VALUES (?, ?, ?, ?)")
      .run("difficulty_bias", ADAPTATION_SCOPES.global, "-1", FETCHED_AT);

    expect(loadPlayerQuiz(quiz.id)?.adaptation).toEqual({
      abilityStart: 2,
      stepUp: 1,
      stepDown: -1,
      difficultyBias: -1,
    });
  });

  it("returns null for a quiz that does not exist", () => {
    expect(loadPlayerQuiz(999)).toBeNull();
  });
});
