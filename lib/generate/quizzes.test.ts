import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  LLM_PROVIDERS,
  QUESTION_MECHANICS,
  QUIZ_STRATEGIES,
  type LlmProvider,
} from "../consts";
import type {
  GenerationInput,
  QuestionDraft,
  QuestionGeneration,
  QuestionRequest,
} from "./providers/types";
import { generateQuiz, toQuizInput } from "./quizzes";
import { QUIZ_TEMPLATES } from "./templates";

const ai = vi.hoisted(() => ({ generateWithPollinations: vi.fn() }));
const rules = vi.hoisted(() => ({ generateWithRules: vi.fn() }));

vi.mock("./providers/pollinations", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./providers/pollinations")>();
  return { ...actual, generateWithPollinations: ai.generateWithPollinations };
});

vi.mock("./providers/rules", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./providers/rules")>();
  return { ...actual, generateWithRules: rules.generateWithRules };
});

/** «Хардкор» asks for three mechanics, so it is the template with three parts. */
const MIXED = QUIZ_TEMPLATES[4];
const SOURCE_ID = 7;
const INPUT: GenerationInput = { topicTitle: "Тема", facts: [], media: [] };

function draft(
  request: QuestionRequest,
  provider: LlmProvider = LLM_PROVIDERS.pollinations,
): QuestionDraft {
  return {
    mechanic: request.mechanic,
    prompt: `Вопрос ${request.mechanic} ${request.count}`,
    explanation: "Цитата",
    sourceId: SOURCE_ID,
    mediaId: request.mechanic === QUESTION_MECHANICS.guessByImage ? 3 : null,
    difficulty: request.difficulty,
    provider,
    options: [
      { text: "Верно", mediaId: null, isCorrect: true },
      { text: "Миф", mediaId: null, isCorrect: false },
    ],
  };
}

function answer(input: GenerationInput, request: QuestionRequest): QuestionGeneration {
  return {
    provider: LLM_PROVIDERS.pollinations,
    questions: [draft(request)],
    usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 },
    fallback: null,
  };
}

beforeEach(() => {
  ai.generateWithPollinations.mockReset();
  rules.generateWithRules.mockReset();
  ai.generateWithPollinations.mockImplementation(
    async (input: GenerationInput, request: QuestionRequest) => answer(input, request),
  );
});

describe("generateQuiz", () => {
  it("asks the AI once per part and keeps the questions in that order", async () => {
    const generation = await generateQuiz(INPUT, MIXED, LLM_PROVIDERS.pollinations);

    expect(ai.generateWithPollinations).toHaveBeenCalledTimes(3);
    expect(ai.generateWithPollinations).toHaveBeenNthCalledWith(1, INPUT, MIXED.parts[0]);
    expect(ai.generateWithPollinations).toHaveBeenNthCalledWith(2, INPUT, MIXED.parts[1]);
    expect(ai.generateWithPollinations).toHaveBeenNthCalledWith(3, INPUT, MIXED.parts[2]);
    expect(generation.questions.map((question) => question.prompt)).toEqual([
      "Вопрос multiple_choice 2",
      "Вопрос true_or_myth 2",
      "Вопрос guess_by_image 1",
    ]);
    expect(generation.usage).toEqual({ promptTokens: 30, completionTokens: 15, totalTokens: 45 });
    expect(generation.provider).toBe(LLM_PROVIDERS.pollinations);
  });

  it("marks a quiz as rules-written when one of its parts fell back", async () => {
    ai.generateWithPollinations.mockImplementation(
      async (input: GenerationInput, request: QuestionRequest) => {
        if (request.mechanic === QUESTION_MECHANICS.guessByImage) {
          return {
            provider: LLM_PROVIDERS.rules,
            questions: [draft(request, LLM_PROVIDERS.rules)],
            usage: null,
            fallback: { reason: "rate_limited", retryAfterMs: 45_000 },
          };
        }
        return answer(input, request);
      },
    );

    const generation = await generateQuiz(INPUT, MIXED, LLM_PROVIDERS.pollinations);

    expect(generation.provider).toBe(LLM_PROVIDERS.rules);
    expect(generation.usage).toEqual({ promptTokens: 20, completionTokens: 10, totalTokens: 30 });
  });

  it("builds with the rules provider without asking the AI", async () => {
    rules.generateWithRules.mockImplementation((input: GenerationInput, request: QuestionRequest) => [
      draft(request, LLM_PROVIDERS.rules),
    ]);

    const generation = await generateQuiz(INPUT, QUIZ_TEMPLATES[0], LLM_PROVIDERS.rules);

    expect(ai.generateWithPollinations).not.toHaveBeenCalled();
    expect(rules.generateWithRules).toHaveBeenCalledWith(INPUT, QUIZ_TEMPLATES[0].parts[0]);
    expect(generation.provider).toBe(LLM_PROVIDERS.rules);
    expect(generation.usage).toBeNull();
    expect(generation.questions).toHaveLength(1);
  });
});

describe("toQuizInput", () => {
  it("takes the mix from the template and turns the drafts into rows", () => {
    const generation = {
      provider: LLM_PROVIDERS.pollinations,
      questions: [
        draft(MIXED.parts[0]),
        {
          ...draft(MIXED.parts[2]),
          options: [
            { text: "Тема", mediaId: 3, isCorrect: true },
            { text: "Другая", mediaId: null, isCorrect: false },
          ],
        },
      ],
      usage: null,
    };

    const quiz = toQuizInput(MIXED, generation);

    expect(quiz).toMatchObject({
      title: "Хардкор",
      strategy: QUIZ_STRATEGIES.mixed,
      mechanicMix: { multiple_choice: 2, true_or_myth: 2, guess_by_image: 1 },
      difficulty: 3,
      provider: LLM_PROVIDERS.pollinations,
    });
    expect(quiz.questions).toHaveLength(2);
    expect(quiz.questions[0]).toMatchObject({
      mechanic: QUESTION_MECHANICS.multipleChoice,
      prompt: "Вопрос multiple_choice 2",
      explanation: "Цитата",
      sourceId: SOURCE_ID,
      mediaId: null,
      difficulty: 3,
    });
    expect(quiz.questions[1].mediaId).toBe(3);
    expect(quiz.questions[1].options).toEqual([
      { text: "Тема", mediaId: 3, isCorrect: true },
      { text: "Другая", mediaId: null, isCorrect: false },
    ]);
  });
});
