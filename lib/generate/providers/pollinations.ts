import { createHash } from "node:crypto";
import { z } from "zod";
import {
  AI_FALLBACK_REASONS,
  LLM_PROVIDERS,
  POLLINATIONS,
  QUESTION_MECHANICS,
  USER_AGENT,
  type AiFallbackReason,
} from "../../consts";
import type { Fact } from "../../db/repo";
import { errorMessage } from "../../helpers";
import { readCache, writeCache } from "../../sources/cache";
import { parseRetryAfter, refused, windowEndsAt, withSlot } from "../../sources/throttle";
import { filterAccurate } from "../gate";
import { questionsFromAnswer } from "./pollinations-answer";
import { buildRequest } from "./pollinations-prompt";
import { generateWithRules } from "./rules";
import { selectFacts } from "./shared";
import type {
  AiUsage,
  GenerationInput,
  QuestionDraft,
  QuestionGeneration,
  QuestionRequest,
} from "./types";

const HOST = new URL(POLLINATIONS.url).host;

/** Конверт, совместимый с OpenAI; текст ответа — строка JSON, которую ещё нужно проверить. */
const completionSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({ content: z.string() }),
        finish_reason: z.string().nullish(),
      }),
    )
    .min(1),
  usage: z
    .object({
      prompt_tokens: z.number(),
      completion_tokens: z.number(),
      total_tokens: z.number(),
    })
    .nullish(),
});

type Completion = z.infer<typeof completionSchema>;

type Attempt =
  | { ok: true; questions: QuestionDraft[]; usage: AiUsage | null }
  | { ok: false; reason: AiFallbackReason; retryAfterMs: number };

/**
 * Одна викторина от провайдера ИИ с провайдером правил как мгновенным запасным путём.
 * Бесплатный лимит, тайм-аут или битый ответ не ждут и не бросают ошибку: правила отвечают сразу.
 */
export async function generateWithPollinations(
  input: GenerationInput,
  request: QuestionRequest,
): Promise<QuestionGeneration> {
  const attempt = await requestPollinations(input, request);
  if (attempt.ok) {
    return {
      provider: LLM_PROVIDERS.pollinations,
      questions: attempt.questions,
      usage: attempt.usage,
      fallback: null,
    };
  }

  return {
    provider: LLM_PROVIDERS.rules,
    questions: generateWithRules(input, request),
    usage: null,
    fallback: { reason: attempt.reason, retryAfterMs: attempt.retryAfterMs },
  };
}

/** Сколько анонимная квота держит хост закрытым; ноль, если запрос можно отправить сейчас. */
export function pollinationsCooldownMs(now: number = Date.now()): number {
  return Math.max(0, windowEndsAt(HOST) - now);
}

async function requestPollinations(
  input: GenerationInput,
  request: QuestionRequest,
): Promise<Attempt> {
  const facts = selectFacts(input.facts, request).slice(0, POLLINATIONS.factWindow);
  const guessByImage = request.mechanic === QUESTION_MECHANICS.guessByImage;
  if (request.count < 1 || facts.length === 0 || (guessByImage && input.media.length === 0)) {
    return { ok: false, reason: AI_FALLBACK_REASONS.noMaterial, retryAfterMs: 0 };
  }

  const body = JSON.stringify(buildRequest(input, request, facts));
  const key = cacheKey(body);

  const cached = readCachedCompletion(key);
  if (cached) {
    const accepted = acceptedQuestions(
      cached.choices[0].message.content,
      input,
      request,
      facts,
    );
    if (accepted.questions.length > 0) {
      return { ok: true, questions: accepted.questions, usage: usageOf(cached) };
    }
  }

  const cooldown = pollinationsCooldownMs();
  if (cooldown > 0) {
    return { ok: false, reason: AI_FALLBACK_REASONS.rateLimited, retryAfterMs: cooldown };
  }

  const outcome = await send(body);
  if (!outcome.ok) return outcome;

  const accepted = acceptedQuestions(
    outcome.completion.choices[0].message.content,
    input,
    request,
    facts,
  );
  if (accepted.questions.length === 0) {
    console.warn("[pollinations] the reply held no usable question");
    return {
      ok: false,
      reason:
        accepted.mapped === 0 ? AI_FALLBACK_REASONS.invalid : AI_FALLBACK_REASONS.inaccurate,
      retryAfterMs: 0,
    };
  }

  writeCachedCompletion(key, outcome.completion);
  return { ok: true, questions: accepted.questions, usage: usageOf(outcome.completion) };
}

/** Разбирает ответ и отбрасывает все вопросы, которые не подтверждает цитата из источника. */
function acceptedQuestions(
  content: string,
  input: GenerationInput,
  request: QuestionRequest,
  facts: readonly Fact[],
): { mapped: number; questions: QuestionDraft[] } {
  const drafts = questionsFromAnswer(content, input, request, facts);
  const { kept, rejected } = filterAccurate(drafts, input);
  for (const item of rejected) {
    console.warn(`[pollinations] question rejected: ${item.reason}`);
  }
  return { mapped: drafts.length, questions: kept };
}

type ResponseOutcome =
  | { ok: true; completion: Completion }
  | { ok: false; reason: AiFallbackReason; retryAfterMs: number };

/** Один POST через общие ворота запросов: без повторов, потому что вместо этого могут ответить правила. */
async function send(body: string): Promise<ResponseOutcome> {
  try {
    return await withSlot(HOST, 0, async () => {
      const response = await fetch(POLLINATIONS.url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json",
          "user-agent": USER_AGENT,
        },
        body,
        signal: AbortSignal.timeout(POLLINATIONS.timeoutMs),
        cache: "no-store",
      });
      return interpret(response);
    });
  } catch (error) {
    const reason = isTimeout(error) ? AI_FALLBACK_REASONS.timeout : AI_FALLBACK_REASONS.network;
    console.warn(`[pollinations] request failed: ${errorMessage(error)}`);
    return { ok: false, reason, retryAfterMs: 0 };
  }
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
}

async function interpret(response: Response): Promise<ResponseOutcome> {
  if (response.status === 402 || response.status === 429) {
    const wait =
      parseRetryAfter(response.headers.get("retry-after")) ?? POLLINATIONS.defaultCooldownMs;
    refused(HOST, wait);
    return { ok: false, reason: AI_FALLBACK_REASONS.rateLimited, retryAfterMs: wait };
  }

  if (!response.ok) {
    console.warn(`[pollinations] HTTP ${response.status}`);
    return { ok: false, reason: AI_FALLBACK_REASONS.http, retryAfterMs: 0 };
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch (error) {
    console.warn(`[pollinations] the reply is not JSON: ${errorMessage(error)}`);
    return { ok: false, reason: AI_FALLBACK_REASONS.invalid, retryAfterMs: 0 };
  }

  const parsed = completionSchema.safeParse(body);
  if (!parsed.success) {
    console.warn("[pollinations] the reply has an unexpected shape");
    return { ok: false, reason: AI_FALLBACK_REASONS.invalid, retryAfterMs: 0 };
  }
  if (parsed.data.choices[0].finish_reason === "length") {
    console.warn("[pollinations] the reply was cut off");
    return { ok: false, reason: AI_FALLBACK_REASONS.invalid, retryAfterMs: 0 };
  }

  return { ok: true, completion: parsed.data };
}

function cacheKey(body: string): string {
  return `pollinations:${createHash("sha256").update(body).digest("hex")}`;
}

function readCachedCompletion(key: string): Completion | undefined {
  let body: unknown;
  try {
    body = readCache(key, POLLINATIONS.cacheTtlMs);
  } catch (error) {
    console.warn(`[pollinations] cache read failed: ${errorMessage(error)}`);
    return undefined;
  }
  if (body === undefined) return undefined;

  const parsed = completionSchema.safeParse(body);
  if (!parsed.success || parsed.data.choices[0].finish_reason === "length") return undefined;
  return parsed.data;
}

function writeCachedCompletion(key: string, completion: Completion): void {
  try {
    writeCache(key, completion);
  } catch (error) {
    console.warn(`[pollinations] cache write failed: ${errorMessage(error)}`);
  }
}

function usageOf(completion: Completion): AiUsage | null {
  const usage = completion.usage;
  if (!usage) return null;
  return {
    promptTokens: usage.prompt_tokens,
    completionTokens: usage.completion_tokens,
    totalTokens: usage.total_tokens,
  };
}

