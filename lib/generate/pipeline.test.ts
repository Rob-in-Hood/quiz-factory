import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  GENERATION_ERROR_REASONS,
  LLM_PROVIDERS,
  QUESTION_MECHANICS,
  QUIZ_SET_STATUSES,
  QUIZ_STRATEGIES,
  RUN_STAGES,
  RUN_STATUSES,
  TOPIC_SOURCE_KINDS,
} from "../consts";
import { closeDb, openDatabase, useDatabase } from "../db/client";
import {
  listFacts,
  listGenerationRuns,
  listQuestions,
  listQuizzes,
  listQuizSets,
  saveFeed,
  saveTopicMedia,
  saveTopicSources,
  type Topic,
  type TopicInput,
  type TopicMedia,
  type TopicMediaInput,
  type TopicSourceInput,
} from "../db/repo";
import { toAppError } from "../errors";
import { GenerationError } from "./error";
import { generateQuizSet, resolveProvider } from "./pipeline";
import type {
  GenerationInput,
  QuestionDraft,
  QuestionGeneration,
  QuestionRequest,
} from "./providers/types";

const wiki = vi.hoisted(() => ({ fetchTopicExtract: vi.fn(), fetchTopicMedia: vi.fn() }));
const ai = vi.hoisted(() => ({ generateWithPollinations: vi.fn() }));

vi.mock("../sources/wikimedia", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../sources/wikimedia")>();
  return {
    ...actual,
    fetchTopicExtract: wiki.fetchTopicExtract,
    fetchTopicMedia: wiki.fetchTopicMedia,
  };
});

vi.mock("./providers/pollinations", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./providers/pollinations")>();
  return { ...actual, generateWithPollinations: ai.generateWithPollinations };
});

const TOPIC_TITLE = "Петров, Иван Иванович";

/** Лид — текст до первого заголовка; каждое предложение становится отдельным фактом. */
const ARTICLE = [
  "Иван Петров — советский инженер-металлург, родился в 1952 году в городе Тула в семье рабочего завода.",
  "В 1961 году он окончил Московский институт стали и сплавов и остался работать на кафедре.",
  "Первый патент на устройство непрерывного литья он получил в 1978 году на заводе в Челябинске.",
  "Метод Петрова применяли на уральских заводах, а его учебник переиздавали шесть раз.",
  "== Биография ==",
  "В 1990 году Петров основал лабораторию прочности при Академии наук и руководил ею двенадцать лет.",
  "Награду Российского союза промышленников за вклад в металлургию инженер получил в 2004 году.",
  "Умер Иван Петров в 2010 году в Москве, оставив после себя сорок научных публикаций и учеников.",
  "Коллеги вспоминали, что чертежи он рисовал от руки и не признавал калькуляторов.",
  "Его именем названа аудитория в Политехническом музее, где он читал лекции студентам.",
  "Институт ежегодно проводит конференцию памяти инженера и вручает стипендию его имени.",
].join("\n");

/** Тот же текст, но сначала заголовок: все факты попадают в основную часть, поэтому викторина по лиду не находит ни одного. */
const BODY_ONLY = `== Биография ==\n${ARTICLE}`;

const TOPIC: TopicInput = {
  title: TOPIC_TITLE,
  wikiTitle: TOPIC_TITLE,
  project: "ru.wikipedia",
  viewsDay: 1000,
  views7d: 5000,
  trendPct: 0.1,
  hasBaseline: true,
  rank: 5,
  daily: [{ date: "2026-12-21", views: 100 }],
  summary: "Кратко о теме",
  leadImageUrl: null,
  leadMedia: null,
  fetchedAt: "2026-12-22T00:00:00.000Z",
};

const ARTICLE_SOURCE: TopicSourceInput = {
  kind: TOPIC_SOURCE_KINDS.article,
  title: TOPIC_TITLE,
  url: "https://ru.wikipedia.org/wiki/Петров,_Иван_Иванович",
  snippet: "Иван Петров — советский инженер-металлург.",
  author: null,
  license: null,
};

const COMMONS_SOURCE: TopicSourceInput = {
  kind: TOPIC_SOURCE_KINDS.commons,
  title: "Викисклад",
  url: "https://commons.wikimedia.org",
  snippet: null,
  author: null,
  license: null,
};

type Seeded = { topic: Topic; articleId: number; media: TopicMedia[] };

function mediaFile(position: number, overrides: Partial<TopicMediaInput> = {}): TopicMediaInput {
  return {
    position,
    filePageUrl: `https://commons.wikimedia.org/wiki/File:Тема-${position}.jpg`,
    thumbUrl: `https://upload.wikimedia.org/wikipedia/commons/thumb/${position}.jpg`,
    license: "CC BY-SA 4.0",
    author: "Автор",
    caption: null,
    ...overrides,
  };
}

function seedTopic(
  media: readonly TopicMediaInput[] = [0, 1, 2, 3].map((position) => mediaFile(position)),
): Seeded {
  const [topic] = saveFeed("ru.wikipedia", [TOPIC]);
  const fetchedAt = new Date().toISOString();
  const sources = saveTopicSources(topic.id, [ARTICLE_SOURCE, COMMONS_SOURCE], fetchedAt);
  const article = sources.find((source) => source.kind === TOPIC_SOURCE_KINDS.article);
  const commons = sources.find((source) => source.kind === TOPIC_SOURCE_KINDS.commons);
  if (!article || !commons) throw new Error("Expected the seeded topic to hold both sources");

  const saved = saveTopicMedia(topic.id, media, commons.id);
  return { topic, articleId: article.id, media: saved };
}

/** Вики отдаёт полный текст статьи; страница темы читает сохранённые материалы. */
function mockExtract(text: string): void {
  wiki.fetchTopicExtract.mockImplementation(async (options: { title: string }) => ({
    title: options.title,
    namespaceId: 0,
    description: null,
    extract: text,
    url: "https://ru.wikipedia.org/wiki/Петров,_Иван_Иванович",
    leadImageUrl: null,
    leadImageName: null,
  }));
}

beforeEach(() => {
  useDatabase(openDatabase(":memory:"));
  wiki.fetchTopicExtract.mockReset();
  ai.generateWithPollinations.mockReset();
});

afterEach(() => {
  closeDb();
  vi.unstubAllEnvs();
});

function thrown(work: () => unknown): unknown {
  try {
    work();
  } catch (error) {
    return error;
  }
  throw new Error("Expected the call to throw");
}

describe("generateQuizSet with the rules provider", () => {
  it("saves the five quizzes with questions, options and a run row for every stage", async () => {
    const { topic, articleId, media } = seedTopic();
    mockExtract(ARTICLE);

    const { set, quizzes } = await generateQuizSet(topic.id, { provider: LLM_PROVIDERS.rules });

    expect(set).toMatchObject({
      topicId: topic.id,
      provider: LLM_PROVIDERS.rules,
      status: QUIZ_SET_STATUSES.ready,
    });
    expect(listQuizSets(topic.id).map((entry) => entry.id)).toEqual([set.id]);
    expect(quizzes.map((quiz) => quiz.title)).toEqual([
      "Что это за тема?",
      "Разминка",
      "Цифры и даты",
      "Верно или миф",
      "Хардкор",
    ]);
    expect(quizzes.map((quiz) => quiz.strategy)).toEqual([
      QUIZ_STRATEGIES.guessByImage,
      QUIZ_STRATEGIES.leadFacts,
      QUIZ_STRATEGIES.clozeNumbers,
      QUIZ_STRATEGIES.trueOrMyth,
      QUIZ_STRATEGIES.mixed,
    ]);
    expect(quizzes.map((quiz) => quiz.difficulty)).toEqual([1, 1, 2, 2, 3]);
    expect(quizzes[1].mechanicMix).toEqual({ multiple_choice: 5 });
    expect(quizzes[4].mechanicMix).toEqual({
      multiple_choice: 2,
      true_or_myth: 2,
      guess_by_image: 1,
    });

    const mediaIds = new Set(media.map((file) => file.id));
    for (const quiz of quizzes) {
      expect(quiz.provider).toBe(LLM_PROVIDERS.rules);
      expect(quiz.generationState).toBe("generated");
      expect(quiz.readiness).toBe("draft");

      const questions = listQuestions(quiz.id);
      expect(questions.length).toBeGreaterThan(0);
      for (const question of questions) {
        expect(question.sourceId).toBe(articleId);
        expect(question.explanation).not.toBeNull();
        expect(question.origin).toBe("generated");
        expect(question.state).toBe("generated");
        expect(question.options.filter((option) => option.isCorrect)).toHaveLength(1);
        if (question.mechanic === QUESTION_MECHANICS.guessByImage) {
          expect(question.mediaId).not.toBeNull();
          expect(mediaIds.has(question.mediaId ?? 0)).toBe(true);
        } else {
          expect(question.mediaId).toBeNull();
        }
      }
    }

    expect(listQuestions(quizzes[0].id)).toHaveLength(media.length);
    expect(listFacts(topic.id).length).toBeGreaterThan(0);

    const runs = listGenerationRuns(topic.id);
    expect(runs.filter((run) => run.stage === RUN_STAGES.questions)).toHaveLength(5);
    expect(
      runs
        .filter((run) => run.stage === RUN_STAGES.questions)
        .every((run) => run.quizId !== null),
    ).toBe(true);
    expect(runs.map((run) => run.stage)).toEqual(
      expect.arrayContaining([RUN_STAGES.sources, RUN_STAGES.facts, RUN_STAGES.media]),
    );
    expect(runs.every((run) => run.status === RUN_STATUSES.ok)).toBe(true);
  });

  it("reads the facts again on every run and marks the new set on top", async () => {
    const { topic } = seedTopic();
    mockExtract(ARTICLE);

    await generateQuizSet(topic.id, { provider: LLM_PROVIDERS.rules });
    const first = listFacts(topic.id);
    const second = await generateQuizSet(topic.id, { provider: LLM_PROVIDERS.rules });

    expect(wiki.fetchTopicExtract).toHaveBeenCalledTimes(2);
    expect(wiki.fetchTopicExtract).toHaveBeenCalledWith(expect.objectContaining({ full: true }));
    expect(listFacts(topic.id).map((fact) => fact.text)).toEqual(first.map((fact) => fact.text));
    expect(listQuizSets(topic.id)[0].id).toBe(second.set.id);
    expect(listQuizSets(topic.id)).toHaveLength(2);
  });

  it("honours LLM_PROVIDER when no provider is passed", async () => {
    vi.stubEnv("LLM_PROVIDER", LLM_PROVIDERS.rules);
    const { topic } = seedTopic();
    mockExtract(ARTICLE);

    const { set } = await generateQuizSet(topic.id);

    expect(set.provider).toBe(LLM_PROVIDERS.rules);
    expect(ai.generateWithPollinations).not.toHaveBeenCalled();
  });
});


function aiDraft(request: QuestionRequest, mediaId: number | null): QuestionDraft {
  return {
    mechanic: request.mechanic,
    prompt: `Вопрос ${request.mechanic}`,
    explanation: "Иван Петров родился в 1952 году в городе Тула.",
    sourceId: 1,
    mediaId,
    difficulty: request.difficulty,
    provider: LLM_PROVIDERS.pollinations,
    options: [
      { text: "Тула", mediaId: null, isCorrect: true },
      { text: "Москва", mediaId: null, isCorrect: false },
    ],
  };
}

function aiAnswer(input: GenerationInput, request: QuestionRequest): QuestionGeneration {
  const mediaId =
    request.mechanic === QUESTION_MECHANICS.guessByImage ? (input.media[0]?.id ?? null) : null;

  return {
    provider: LLM_PROVIDERS.pollinations,
    questions: [aiDraft(request, mediaId)],
    usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 },
    fallback: null,
  };
}

describe("generateQuizSet with the AI provider", () => {
  it("marks the quizzes pollinations and adds up the tokens of the mixed quiz", async () => {
    const { topic } = seedTopic();
    mockExtract(ARTICLE);
    ai.generateWithPollinations.mockImplementation(
      async (input: GenerationInput, request: QuestionRequest) => aiAnswer(input, request),
    );

    const { quizzes } = await generateQuizSet(topic.id, { provider: LLM_PROVIDERS.pollinations });

    expect(quizzes.every((quiz) => quiz.provider === LLM_PROVIDERS.pollinations)).toBe(true);
    const runs = listGenerationRuns(topic.id).filter((run) => run.stage === RUN_STAGES.questions);
    expect(runs).toHaveLength(5);
    expect(runs.every((run) => run.provider === LLM_PROVIDERS.pollinations)).toBe(true);

    const mixedRun = runs.find((run) => run.quizId === quizzes[4].id);
    expect(mixedRun?.usage).toEqual({ promptTokens: 30, completionTokens: 15, totalTokens: 45 });
    expect(runs.find((run) => run.quizId === quizzes[0].id)?.usage).toEqual({
      promptTokens: 10,
      completionTokens: 5,
      totalTokens: 15,
    });
    expect(ai.generateWithPollinations).toHaveBeenCalledTimes(7);
  });

  it("marks a quiz as rules-written when one of its parts fell back", async () => {
    const { topic } = seedTopic();
    mockExtract(ARTICLE);
    ai.generateWithPollinations.mockImplementation(
      async (input: GenerationInput, request: QuestionRequest) => {
        const answer = aiAnswer(input, request);
        // Сложная викторина просит один вопрос с картинкой; эта часть переходит на мгновенные правила.
        if (request.mechanic === QUESTION_MECHANICS.guessByImage && request.count === 1) {
          const [draft] = answer.questions;
          return {
            provider: LLM_PROVIDERS.rules,
            questions: [{ ...draft, provider: LLM_PROVIDERS.rules }],
            usage: null,
            fallback: { reason: "rate_limited", retryAfterMs: 45_000 },
          };
        }
        return answer;
      },
    );

    const { quizzes } = await generateQuizSet(topic.id, { provider: LLM_PROVIDERS.pollinations });

    expect(quizzes[0].provider).toBe(LLM_PROVIDERS.pollinations);
    expect(quizzes[4].provider).toBe(LLM_PROVIDERS.rules);
    const mixedRun = listGenerationRuns(topic.id).find(
      (run) => run.stage === RUN_STAGES.questions && run.quizId === quizzes[4].id,
    );
    expect(mixedRun?.provider).toBe(LLM_PROVIDERS.rules);
  });
});


describe("generateQuizSet failures", () => {
  it("stops at the facts stage when the article is too short", async () => {
    const { topic } = seedTopic();
    mockExtract("Короткая статья о теме.");

    await expect(generateQuizSet(topic.id, { provider: LLM_PROVIDERS.rules })).rejects.toMatchObject(
      {
        reason: GENERATION_ERROR_REASONS.shortText,
        stage: RUN_STAGES.facts,
      },
    );

    const [set] = listQuizSets(topic.id);
    expect(set.status).toBe(QUIZ_SET_STATUSES.failed);
    expect(listFacts(topic.id)).toEqual([]);
    const runs = listGenerationRuns(topic.id);
    expect(
      runs.some((run) => run.stage === RUN_STAGES.facts && run.status === RUN_STATUSES.failed),
    ).toBe(true);
    expect(runs.some((run) => run.stage === RUN_STAGES.questions)).toBe(false);

    const failure = new GenerationError(GENERATION_ERROR_REASONS.shortText, {
      stage: RUN_STAGES.facts,
    });
    expect(toAppError(failure)).toMatchObject({
      title: "Мало материала для вопросов",
      stage: RUN_STAGES.facts,
      retryable: false,
    });
  });

  it("stops at the questions stage when a quiz gets no questions and keeps the finished ones", async () => {
    const { topic } = seedTopic();
    mockExtract(BODY_ONLY);

    await expect(generateQuizSet(topic.id, { provider: LLM_PROVIDERS.rules })).rejects.toMatchObject(
      {
        reason: GENERATION_ERROR_REASONS.noQuestions,
        stage: RUN_STAGES.questions,
        subject: "Разминка",
      },
    );

    const [set] = listQuizSets(topic.id);
    expect(set.status).toBe(QUIZ_SET_STATUSES.failed);
    expect(listQuizzes(set.id).map((quiz) => quiz.strategy)).toEqual([
      QUIZ_STRATEGIES.guessByImage,
    ]);

    const failed = listGenerationRuns(topic.id).find((run) => run.status === RUN_STATUSES.failed);
    expect(failed).toMatchObject({ stage: RUN_STAGES.questions, quizId: null });
    expect(failed?.error).toContain(QUIZ_STRATEGIES.leadFacts);
  });

  it("stops at the media stage when a shown file has no licence", async () => {
    const { topic } = seedTopic([mediaFile(0, { license: null }), mediaFile(1), mediaFile(2)]);
    mockExtract(ARTICLE);

    await expect(generateQuizSet(topic.id, { provider: LLM_PROVIDERS.rules })).rejects.toMatchObject(
      {
        reason: GENERATION_ERROR_REASONS.mediaMissing,
        stage: RUN_STAGES.media,
        subject: "Что это за тема?",
      },
    );

    const [set] = listQuizSets(topic.id);
    expect(set.status).toBe(QUIZ_SET_STATUSES.failed);
    expect(listQuizzes(set.id)).toHaveLength(5);
    expect(
      listGenerationRuns(topic.id).some(
        (run) => run.stage === RUN_STAGES.media && run.status === RUN_STATUSES.failed,
      ),
    ).toBe(true);
  });

  it("reports an unknown topic without creating a set", async () => {
    await expect(generateQuizSet(999, { provider: LLM_PROVIDERS.rules })).rejects.toMatchObject({
      reason: GENERATION_ERROR_REASONS.topicMissing,
      stage: null,
    });

    expect(listQuizSets(999)).toEqual([]);
  });
});

describe("resolveProvider", () => {
  it("falls back to pollinations and accepts rules", () => {
    expect(resolveProvider(undefined)).toBe(LLM_PROVIDERS.pollinations);
    expect(resolveProvider(LLM_PROVIDERS.rules)).toBe(LLM_PROVIDERS.rules);
  });

  it("turns an unknown LLM_PROVIDER into a config error without a stage", () => {
    const failure = thrown(() => resolveProvider("openai"));

    expect(failure).toBeInstanceOf(GenerationError);
    const error = toAppError(failure);
    expect(error).toMatchObject({
      kind: "config",
      title: "Ошибка в настройках",
      retryable: false,
    });
    expect(error.stage).toBeUndefined();
    expect(error.message).toContain("LLM_PROVIDER");
  });
});

