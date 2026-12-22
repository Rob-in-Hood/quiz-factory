import { afterEach, beforeEach } from "vitest";
import { LLM_PROVIDERS, QUESTION_MECHANICS, QUIZ_STRATEGIES } from "../consts";
import type { TopicMediaItem } from "../types";
import { closeDb, openDatabase, useDatabase } from "./client";
import { saveTopicSources, type TopicMediaInput, type TopicSourceInput } from "./materials";
import type { QuestionInput } from "./questions";
import { createQuizSet, type QuizSet } from "./quiz-sets";
import { saveQuiz, type Quiz } from "./quizzes";
import { saveFeed, type TopicInput } from "./topics";

export const FETCHED_AT = "2026-12-12T00:00:00.000Z";

/** Points the repository at an in-memory database and closes it after the file is done. */
export function useTestDatabase(): void {
  beforeEach(() => {
    useDatabase(openDatabase(":memory:"));
  });

  afterEach(() => {
    closeDb();
  });
}

export function topic(title: string, overrides: Partial<TopicInput> = {}): TopicInput {
  return {
    title,
    wikiTitle: title,
    project: "ru.wikipedia",
    viewsDay: 1000,
    views7d: 5000,
    trendPct: 0.1,
    hasBaseline: true,
    rank: 5,
    daily: [{ date: "2026-12-09", views: 100 }],
    summary: "Кратко о теме",
    leadImageUrl: null,
    leadMedia: null,
    fetchedAt: "2026-12-09T00:00:00.000Z",
    ...overrides,
  };
}

export const LEAD_MEDIA: TopicMediaItem = {
  fileTitle: "File:Тема.jpg",
  filePageUrl: "https://commons.wikimedia.org/wiki/File:%D0%A2%D0%B5%D0%BC%D0%B0.jpg",
  thumbUrl: "https://upload.wikimedia.org/wikipedia/commons/thumb/1/1a/%D0%A2%D0%B5%D0%BC%D0%B0.jpg/800px.jpg",
  mime: "image/jpeg",
  width: 1200,
  license: "CC BY-SA 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0",
  author: "Иван Иванов",
  caption: null,
  isLead: true,
};

export const ARTICLE_SOURCE: TopicSourceInput = {
  kind: "article",
  title: "Тема",
  url: "https://ru.wikipedia.org/wiki/Тема",
  snippet: "Кратко о теме",
  author: null,
  license: null,
};

export const COMMONS_SOURCE: TopicSourceInput = {
  kind: "commons",
  title: "Викисклад",
  url: "https://commons.wikimedia.org",
  snippet: null,
  author: null,
  license: null,
};

export const GALLERY_FILE: TopicMediaInput = {
  position: 0,
  filePageUrl: "https://commons.wikimedia.org/wiki/File:Тема.jpg",
  thumbUrl: "https://upload.wikimedia.org/wikipedia/commons/thumb/Тема.jpg/800px.jpg",
  license: "CC BY-SA 4.0",
  author: "Иван Иванов",
  caption: "Портрет",
};

/** A topic with its article source: facts cite the source they were read from. */
export function topicWithArticle(): { topicId: number; sourceId: number } {
  const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);
  const [article] = saveTopicSources(stored.id, [ARTICLE_SOURCE], FETCHED_AT);
  return { topicId: stored.id, sourceId: article.id };
}

export function questionInput(sourceId: number, overrides: Partial<QuestionInput> = {}): QuestionInput {
  return {
    mechanic: QUESTION_MECHANICS.multipleChoice,
    prompt: "Заполните пропуск: …",
    explanation: "Цитата про год",
    sourceId,
    mediaId: null,
    difficulty: 2,
    options: [
      { text: "1952", mediaId: null, isCorrect: true },
      { text: "1961", mediaId: null, isCorrect: false },
    ],
    ...overrides,
  };
}

/** A topic with its article, a quiz set and one quiz with the given number of questions. */
export function seedQuiz(questionCount = 1): { set: QuizSet; quiz: Quiz } {
  const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);
  const [article] = saveTopicSources(stored.id, [ARTICLE_SOURCE], FETCHED_AT);
  const set = createQuizSet(stored.id, LLM_PROVIDERS.rules, FETCHED_AT);
  const quiz = saveQuiz(set.id, {
    title: "Разминка",
    strategy: QUIZ_STRATEGIES.leadFacts,
    mechanicMix: { multiple_choice: questionCount },
    difficulty: 1,
    provider: LLM_PROVIDERS.rules,
    questions: Array.from({ length: questionCount }, () => questionInput(article.id)),
  });
  return { set, quiz };
}
