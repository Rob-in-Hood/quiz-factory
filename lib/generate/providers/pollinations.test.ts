import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const cache = vi.hoisted(() => new Map<string, unknown>());
vi.mock("../../sources/cache", () => ({
  readCache: (key: string) => cache.get(key),
  writeCache: (key: string, body: unknown) => {
    cache.set(key, body);
  },
}));

import {
  AI_FALLBACK_REASONS,
  LLM_PROVIDERS,
  POLLINATIONS,
  QUESTION_MECHANICS,
  RULES,
  type QuestionMechanic,
} from "../../consts";
import type { Fact, TopicMedia } from "../../db/repo";
import { resetThrottle } from "../../sources/throttle";
import { generateWithPollinations, pollinationsCooldownMs } from "./pollinations";
import type { GenerationInput, QuestionRequest } from "./types";

const TOPIC = "Супонев, Сергей Евгеньевич";
const LEAD_BIRTH = "Родился 28 января 1963 года в селе Абрамцево Московской области.";
const LEAD_PROGRAMS =
  "В 1998—2001 годах — руководитель дирекции детских и развлекательных программ на телеканале «ОРТ».";
const BODY_SHOW =
  "Создатель российской версии реалити-шоу «Последний герой», автор его русскоязычного названия.";
const BODY_NUMBER =
  "В базе сервиса более 85 миллионов загруженных пользователями изображений и альбомов.";

function fact(id: number, text: string, overrides: Partial<Fact> = {}): Fact {
  return {
    id,
    topicId: 1,
    sourceId: 10,
    text,
    snippet: text,
    section: "body",
    factType: "statement",
    difficultyHint: null,
    ...overrides,
  };
}

function topicFacts(): Fact[] {
  return [
    fact(1, LEAD_BIRTH, { section: "lead", factType: "date", sourceId: 4 }),
    fact(2, LEAD_PROGRAMS, { section: "lead", factType: "date", sourceId: 5 }),
    fact(3, BODY_SHOW, { section: "body", factType: "entity", sourceId: 6 }),
    fact(4, BODY_NUMBER, { section: "body", factType: "number", sourceId: 6 }),
  ];
}

function mediaFile(id: number): TopicMedia {
  return {
    id,
    sourceId: 5,
    position: id,
    filePageUrl: `https://commons.wikimedia.org/wiki/File:${id}`,
    thumbUrl: `https://upload.wikimedia.org/wikipedia/commons/thumb/${id}.jpg`,
    license: "CC BY-SA 4.0",
    author: "Автор",
    caption: null,
  };
}

function input(overrides: Partial<GenerationInput> = {}): GenerationInput {
  return {
    topicTitle: TOPIC,
    facts: topicFacts(),
    media: [mediaFile(7), mediaFile(8)],
    ...overrides,
  };
}

function request(
  mechanic: QuestionMechanic = QUESTION_MECHANICS.multipleChoice,
  overrides: Partial<QuestionRequest> = {},
): QuestionRequest {
  return { mechanic, count: RULES.questionsPerQuiz, difficulty: 2, ...overrides };
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(headers),
    json: async () => body,
  } as unknown as Response;
}

type CompletionOptions = {
  finishReason?: string;
  status?: number;
  headers?: Record<string, string>;
};

function completion(content: string, options: CompletionOptions = {}): Response {
  return json(
    {
      id: "pllns_test",
      object: "chat.completion",
      created: 0,
      model: "gpt-6-luna-classic",
      choices: [
        {
          index: 0,
          message: { role: "assistant", content },
          finish_reason: options.finishReason ?? "stop",
        },
      ],
      usage: { prompt_tokens: 120, completion_tokens: 80, total_tokens: 200 },
      user_tier: "anonymous",
    },
    options.status ?? 200,
    options.headers,
  );
}

type Call = { url: string; init: RequestInit };

function stubFetch(handler: (call: Call) => Response | Promise<Response>): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", async (url: string | URL, init?: RequestInit) => {
    const call = { url: String(url), init: init ?? {} };
    calls.push(call);
    return handler(call);
  });
  return calls;
}

function sentBody(call: Call): { model: string; messages: { role: string; content: string }[] } {
  return JSON.parse(String(call.init.body)) as {
    model: string;
    messages: { role: string; content: string }[];
  };
}

function clozeAnswer() {
  return {
    questions: [
      {
        factId: 1,
        mediaId: null,
        prompt: "Родился 28 января … года в селе Абрамцево Московской области.",
        answer: "1963",
        distractors: ["1958", "1971", "1965"],
      },
      {
        factId: 2,
        mediaId: null,
        prompt: "В 1998—2001 годах — руководитель дирекции детских и развлекательных программ на телеканале «…».",
        answer: "ОРТ",
        distractors: ["НТВ", "РТР", "ТВ-6"],
      },
    ],
  };
}

function correctOptions(question: { options: { text: string; isCorrect: boolean }[] }) {
  return question.options.filter((option) => option.isCorrect);
}

beforeEach(() => {
  cache.clear();
  resetThrottle();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetThrottle();
});

describe("generateWithPollinations", () => {
  it("asks the model once per quiz and keeps the quote and source of the fact", async () => {
    const calls = stubFetch(() => completion(JSON.stringify(clozeAnswer())));

    const generation = await generateWithPollinations(input(), request());

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(POLLINATIONS.url);
    expect(calls[0].init.method).toBe("POST");
    expect(new Headers(calls[0].init.headers).get("content-type")).toBe("application/json");

    const body = sentBody(calls[0]);
    expect(Object.keys(body).sort()).toEqual(["messages", "model"]);
    expect(body.model).toBe(POLLINATIONS.model);
    expect(body.messages).toHaveLength(2);
    expect(body.messages[0].role).toBe("system");
    expect(body.messages[1].role).toBe("user");
    expect(body.messages[1].content).toContain(`Тема: «${TOPIC}».`);
    expect(body.messages[1].content).toContain(`[1] (date, lead) ${LEAD_BIRTH}`);
    expect(body.messages[1].content).toContain("Заполните пропуск");
    expect(body.messages[1].content).not.toContain("Файлы (mediaId)");

    expect(generation.provider).toBe(LLM_PROVIDERS.pollinations);
    expect(generation.fallback).toBeNull();
    expect(generation.usage).toEqual({
      promptTokens: 120,
      completionTokens: 80,
      totalTokens: 200,
    });
    expect(generation.questions).toHaveLength(2);

    const [first, second] = generation.questions;
    expect(first.mechanic).toBe(QUESTION_MECHANICS.multipleChoice);
    expect(first.provider).toBe(LLM_PROVIDERS.pollinations);
    expect(first.difficulty).toBe(2);
    expect(first.explanation).toBe(LEAD_BIRTH);
    expect(first.sourceId).toBe(4);
    expect(first.mediaId).toBeNull();
    expect(first.prompt).toBe(
      "Заполните пропуск: Родился 28 января … года в селе Абрамцево Московской области.",
    );
    expect(first.options.map((option) => option.text)).toEqual(["1963", "1958", "1971", "1965"]);
    expect(correctOptions(first).map((option) => option.text)).toEqual(["1963"]);

    expect(second.explanation).toBe(LEAD_PROGRAMS);
    expect(second.sourceId).toBe(5);
    expect(second.options.map((option) => option.text)).toEqual(["НТВ", "ОРТ", "РТР", "ТВ-6"]);
    expect(correctOptions(second).map((option) => option.text)).toEqual(["ОРТ"]);
  });

  it("keeps the reply in the cache so a repeat call makes no request", async () => {
    const calls = stubFetch(() => completion(JSON.stringify(clozeAnswer())));

    const first = await generateWithPollinations(input(), request());
    const second = await generateWithPollinations(input(), request());

    expect(calls).toHaveLength(1);
    expect(cache.size).toBe(1);
    expect(second.provider).toBe(LLM_PROVIDERS.pollinations);
    expect(second.questions).toEqual(first.questions);
    expect(second.usage).toEqual(first.usage);

    const third = await generateWithPollinations(
      input(),
      request(QUESTION_MECHANICS.multipleChoice, { count: 1 }),
    );
    expect(calls).toHaveLength(2);
    expect(third.questions).toHaveLength(1);
  });

  it("accepts JSON wrapped in a code fence", async () => {
    stubFetch(() => completion(`\`\`\`json\n${JSON.stringify(clozeAnswer())}\n\`\`\``));

    const generation = await generateWithPollinations(input(), request());

    expect(generation.provider).toBe(LLM_PROVIDERS.pollinations);
    expect(generation.questions).toHaveLength(2);
  });

  it("falls back to rules at once on a 402 FREE_LIMIT and remembers the pause", async () => {
    const calls = stubFetch(() =>
      json(
        { status: 402, success: false, error: { code: "FREE_LIMIT" } },
        402,
        { "retry-after": "30" },
      ),
    );
    const started = Date.now();

    const generation = await generateWithPollinations(
      input(),
      request(QUESTION_MECHANICS.trueOrMyth),
    );

    expect(Date.now() - started).toBeLessThan(500);
    expect(calls).toHaveLength(1);
    expect(generation.provider).toBe(LLM_PROVIDERS.rules);
    expect(generation.usage).toBeNull();
    expect(generation.fallback).toEqual({
      reason: AI_FALLBACK_REASONS.rateLimited,
      retryAfterMs: 30_000,
    });
    expect(generation.questions.length).toBeGreaterThan(0);
    for (const question of generation.questions) {
      expect(question.provider).toBe(LLM_PROVIDERS.rules);
    }
    expect(pollinationsCooldownMs()).toBeGreaterThan(25_000);
    expect(pollinationsCooldownMs()).toBeLessThanOrEqual(30_000);

    // Пока окно закрыто, из приложения не уходит ни один запрос.
    const second = await generateWithPollinations(
      input(),
      request(QUESTION_MECHANICS.multipleChoice),
    );
    expect(calls).toHaveLength(1);
    expect(second.provider).toBe(LLM_PROVIDERS.rules);
    expect(second.fallback?.reason).toBe(AI_FALLBACK_REASONS.rateLimited);
    expect(second.fallback?.retryAfterMs).toBeGreaterThan(0);
  });

  it("uses the 45-second anonymous pause when a 402 has no Retry-After", async () => {
    stubFetch(() => json({ status: 402, success: false }, 402));

    const generation = await generateWithPollinations(
      input(),
      request(QUESTION_MECHANICS.trueOrMyth),
    );

    expect(generation.fallback).toEqual({
      reason: AI_FALLBACK_REASONS.rateLimited,
      retryAfterMs: POLLINATIONS.defaultCooldownMs,
    });
  });

  it("treats a timeout, a network failure and an HTTP error as one-shot failures", async () => {
    const failure = async (
      respond: (call: Call) => Response | Promise<Response>,
      reason: string,
    ) => {
      const calls = stubFetch(respond);
      const generation = await generateWithPollinations(
        input(),
        request(QUESTION_MECHANICS.trueOrMyth),
      );

      expect(calls).toHaveLength(1);
      expect(generation.provider).toBe(LLM_PROVIDERS.rules);
      expect(generation.fallback).toEqual({ reason, retryAfterMs: 0 });
      expect(pollinationsCooldownMs()).toBe(0);
    };

    await failure(() => {
      throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    }, AI_FALLBACK_REASONS.timeout);
    await failure(() => {
      throw new TypeError("fetch failed");
    }, AI_FALLBACK_REASONS.network);
    await failure(() => json({ error: "boom" }, 500), AI_FALLBACK_REASONS.http);
  });

  it("falls back when the reply is unreadable, has another shape or was cut off", async () => {
    const replies = [
      completion("это не JSON"),
      completion(JSON.stringify({ questions: [] })),
      completion(JSON.stringify({ questions: [{ factId: 1 }] })),
      completion(
        JSON.stringify({ questions: [{ ...clozeAnswer().questions[0], explanation: "лишнее" }] }),
      ),
      completion('{"questions":[{"factId":1', { finishReason: "length" }),
      json({ nope: true }),
    ];

    for (const reply of replies) {
      stubFetch(() => reply);
      const generation = await generateWithPollinations(
        input(),
        request(QUESTION_MECHANICS.trueOrMyth),
      );

      expect(generation.provider).toBe(LLM_PROVIDERS.rules);
      expect(generation.fallback).toEqual({
        reason: AI_FALLBACK_REASONS.invalid,
        retryAfterMs: 0,
      });
    }
  });

  it("maps a true-or-myth quiz with the fixed labels", async () => {
    const mythStatement =
      "В 1998—1963 годах — руководитель дирекции детских и развлекательных программ на телеканале «ОРТ».";
    const answer = {
      questions: [
        { factId: 1, mediaId: null, prompt: LEAD_BIRTH, answer: "Верно", distractors: [] },
        {
          factId: 2,
          mediaId: null,
          prompt: `Верно или миф: ${mythStatement}`,
          answer: "миф",
          distractors: [],
        },
        { factId: 3, mediaId: null, prompt: BODY_SHOW, answer: "Правда", distractors: [] },
      ],
    };
    stubFetch(() => completion(JSON.stringify(answer)));

    const generation = await generateWithPollinations(
      input(),
      request(QUESTION_MECHANICS.trueOrMyth),
    );

    expect(generation.provider).toBe(LLM_PROVIDERS.pollinations);
    expect(generation.questions).toHaveLength(2);

    const [truth, myth] = generation.questions;
    expect(truth.prompt).toBe(`Верно или миф: ${LEAD_BIRTH}`);
    expect(truth.options).toEqual([
      { text: "Верно", mediaId: null, isCorrect: true },
      { text: "Миф", mediaId: null, isCorrect: false },
    ]);
    expect(myth.prompt).toBe(`Верно или миф: ${mythStatement}`);
    expect(myth.prompt.match(/Верно или миф:/g)).toHaveLength(1);
    expect(myth.options).toEqual([
      { text: "Верно", mediaId: null, isCorrect: false },
      { text: "Миф", mediaId: null, isCorrect: true },
    ]);
    expect(myth.explanation).toBe(LEAD_PROGRAMS);
    expect(myth.sourceId).toBe(5);
  });

  it("falls back to rules when the quote cannot prove any question", async () => {
    const answer = {
      questions: [
        {
          factId: 1,
          mediaId: null,
          prompt: "Родился 28 января 1963 года в городе Москве.",
          answer: "Верно",
          distractors: [],
        },
      ],
    };
    stubFetch(() => completion(JSON.stringify(answer)));

    const generation = await generateWithPollinations(
      input(),
      request(QUESTION_MECHANICS.trueOrMyth),
    );

    expect(generation.provider).toBe(LLM_PROVIDERS.rules);
    expect(generation.questions.length).toBeGreaterThan(0);
    for (const question of generation.questions) {
      expect(question.provider).toBe(LLM_PROVIDERS.rules);
    }
    expect(generation.fallback).toEqual({
      reason: AI_FALLBACK_REASONS.inaccurate,
      retryAfterMs: 0,
    });
  });

  it("keeps the questions the quote proves and drops the rest of the reply", async () => {
    const answer = {
      questions: [
        ...clozeAnswer().questions,
        {
          factId: 1,
          mediaId: null,
          prompt: "Родился 28 января … года в селе Абрамцево Московской области.",
          answer: "1958",
          distractors: ["1963", "1971", "1965"],
        },
      ],
    };
    stubFetch(() => completion(JSON.stringify(answer)));

    const generation = await generateWithPollinations(input(), request());

    expect(generation.provider).toBe(LLM_PROVIDERS.pollinations);
    expect(generation.fallback).toBeNull();
    expect(generation.questions).toHaveLength(2);
    expect(generation.questions.map((question) => question.explanation)).toEqual([
      LEAD_BIRTH,
      LEAD_PROGRAMS,
    ]);
  });

  it("asks guess-by-image with a stored file and names that do not repeat the topic", async () => {
    const answer = {
      questions: [
        {
          factId: 1,
          mediaId: 7,
          prompt: "Что это за тема?",
          answer: TOPIC,
          distractors: ["Сергей", "«Последний герой»", "ОРТ", "Абрамцево"],
        },
        {
          factId: 1,
          mediaId: 99,
          prompt: "Что это за тема?",
          answer: TOPIC,
          distractors: ["«Машина времени»", "НТВ", "РТР"],
        },
      ],
    };
    const calls = stubFetch(() => completion(JSON.stringify(answer)));

    const generation = await generateWithPollinations(
      input(),
      request(QUESTION_MECHANICS.guessByImage),
    );

    expect(generation.provider).toBe(LLM_PROVIDERS.pollinations);
    expect(generation.questions).toHaveLength(1);

    const [question] = generation.questions;
    expect(question.mechanic).toBe(QUESTION_MECHANICS.guessByImage);
    expect(question.mediaId).toBe(7);
    expect(question.prompt).toBe("Что это за тема?");
    expect(question.explanation).toBe(LEAD_BIRTH);
    expect(question.options.map((option) => option.text)).toEqual([
      TOPIC,
      "«Последний герой»",
      "ОРТ",
      "Абрамцево",
    ]);
    expect(correctOptions(question)).toHaveLength(1);
    expect(question.options.some((option) => option.text === "Сергей")).toBe(false);

    const prompt = sentBody(calls[0]).messages[1].content;
    expect(prompt).toContain("Файлы (mediaId):");
    expect(prompt).toContain("[7]");
    expect(prompt).toContain("[8]");
  });

  it("drops a question that cites a fact the request did not offer", async () => {
    const answer = {
      questions: [
        {
          factId: 999,
          mediaId: null,
          prompt: "…",
          answer: "2001",
          distractors: ["1998", "1997", "1999"],
        },
        ...clozeAnswer().questions,
      ],
    };
    stubFetch(() => completion(JSON.stringify(answer)));

    const generation = await generateWithPollinations(input(), request());

    expect(generation.provider).toBe(LLM_PROVIDERS.pollinations);
    expect(generation.questions).toHaveLength(2);
    expect(generation.questions.map((question) => question.sourceId)).toEqual([4, 5]);
  });

  it("gives rules when no question points at real material", async () => {
    const answer = {
      questions: [
        {
          factId: 999,
          mediaId: null,
          prompt: "…",
          answer: "2001",
          distractors: ["1998", "1997", "1999"],
        },
      ],
    };
    stubFetch(() => completion(JSON.stringify(answer)));

    const generation = await generateWithPollinations(input(), request());

    expect(generation.provider).toBe(LLM_PROVIDERS.rules);
    expect(generation.fallback).toEqual({
      reason: AI_FALLBACK_REASONS.invalid,
      retryAfterMs: 0,
    });
  });

  it("offers the model only the facts the request allows", async () => {
    const answer = {
      questions: [
        {
          factId: 3,
          mediaId: null,
          prompt: "Создатель российской версии реалити-шоу «…», автор его русскоязычного названия.",
          answer: "Последний герой",
          distractors: ["Машина времени", "Зов джунглей", "КОАПП"],
        },
        ...clozeAnswer().questions.slice(0, 1),
      ],
    };
    const calls = stubFetch(() => completion(JSON.stringify(answer)));

    const generation = await generateWithPollinations(
      input(),
      request(QUESTION_MECHANICS.multipleChoice, { section: "lead" }),
    );

    const prompt = sentBody(calls[0]).messages[1].content;
    expect(prompt).toContain(`[1] (date, lead) ${LEAD_BIRTH}`);
    expect(prompt).not.toContain(BODY_SHOW);

    expect(generation.provider).toBe(LLM_PROVIDERS.pollinations);
    expect(generation.questions).toHaveLength(1);
    expect(generation.questions[0].sourceId).toBe(4);
  });

  it("caps the facts one request carries", async () => {
    const many = Array.from({ length: POLLINATIONS.factWindow + 2 }, (_, index) =>
      fact(index + 1, `Факт номер ${index + 1} про событие длиною в предложение.`, {
        sourceId: 10 + index,
        factType: "date",
      }),
    );
    const answer = {
      questions: [
        {
          factId: 1,
          mediaId: null,
          prompt: "Факт номер … про событие длиною в предложение.",
          answer: "1",
          distractors: ["2", "3", "4"],
        },
      ],
    };
    const calls = stubFetch(() => completion(JSON.stringify(answer)));

    const generation = await generateWithPollinations(
      input({ facts: many }),
      request(QUESTION_MECHANICS.multipleChoice, { count: 1 }),
    );

    const prompt = sentBody(calls[0]).messages[1].content;
    expect(prompt).toContain(`[${POLLINATIONS.factWindow}]`);
    expect(prompt).not.toContain(`[${POLLINATIONS.factWindow + 1}]`);
    expect(generation.provider).toBe(LLM_PROVIDERS.pollinations);
    expect(generation.questions).toHaveLength(1);
  });

  it("skips the request when there is nothing to build from", async () => {
    const calls = stubFetch(() => completion(JSON.stringify(clozeAnswer())));

    const noMedia = await generateWithPollinations(
      input({ media: [] }),
      request(QUESTION_MECHANICS.guessByImage),
    );
    const noFacts = await generateWithPollinations(
      input({ facts: [] }),
      request(QUESTION_MECHANICS.multipleChoice),
    );

    expect(calls).toHaveLength(0);
    expect(noMedia.provider).toBe(LLM_PROVIDERS.rules);
    expect(noMedia.fallback).toEqual({
      reason: AI_FALLBACK_REASONS.noMaterial,
      retryAfterMs: 0,
    });
    expect(noFacts.provider).toBe(LLM_PROVIDERS.rules);
    expect(noFacts.fallback).toEqual({
      reason: AI_FALLBACK_REASONS.noMaterial,
      retryAfterMs: 0,
    });
  });
});

