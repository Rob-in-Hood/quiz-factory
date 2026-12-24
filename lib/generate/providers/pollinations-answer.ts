import { z } from "zod";
import { LLM_PROVIDERS, POLLINATIONS, QUESTION_MECHANICS, RULES } from "../../consts";
import type { Fact } from "../../db/repo";
import { BLANK, namesAnotherTopic } from "../distractors";
import { ANSWERS, PROMPTS, arrangeOptions, truthOptions } from "./shared";
import type { GenerationInput, QuestionDraft, QuestionRequest } from "./types";

/** Ответ, который должна вернуть модель: id факта, формулировка и верные и неверные значения. */
const modelQuestionSchema = z.strictObject({
  factId: z.number().int().positive(),
  mediaId: z.number().int().positive().nullish(),
  prompt: z.string().trim().min(1).max(POLLINATIONS.maxPromptChars),
  answer: z.string().trim().min(1).max(POLLINATIONS.maxOptionChars),
  distractors: z.array(z.string().trim().min(1).max(POLLINATIONS.maxOptionChars)),
});

const modelAnswerSchema = z.strictObject({
  questions: z.array(modelQuestionSchema).min(1),
});

type ModelQuestion = z.infer<typeof modelQuestionSchema>;

/**
 * Превращает текст ответа в черновики, у которых цитаты и источники берутся из сохранённых фактов.
 * Вопрос, ссылающийся на факт или файл вне запроса или нарушающий свою механику, отбрасывается.
 */
export function questionsFromAnswer(
  content: string,
  input: GenerationInput,
  request: QuestionRequest,
  offered: readonly Fact[],
): QuestionDraft[] {
  const questions = parseQuestions(content);
  if (!questions) return [];
  return mapQuestions(questions, input, request, offered);
}

function parseQuestions(content: string): ModelQuestion[] | null {
  const data = parseJson(content);
  if (data === undefined) return null;

  const parsed = modelAnswerSchema.safeParse(data);
  return parsed.success ? parsed.data.questions : null;
}

/** Модель может обернуть JSON в блок кода или в фразу; сам объект всё равно должен пройти проверку. */
function parseJson(content: string): unknown {
  try {
    return JSON.parse(content) as unknown;
  } catch {
    const start = content.indexOf("{");
    const end = content.lastIndexOf("}");
    if (start === -1 || end <= start) return undefined;
    try {
      return JSON.parse(content.slice(start, end + 1)) as unknown;
    } catch {
      return undefined;
    }
  }
}

function mapQuestions(
  questions: readonly ModelQuestion[],
  input: GenerationInput,
  request: QuestionRequest,
  offered: readonly Fact[],
): QuestionDraft[] {
  const facts = new Map(offered.map((fact) => [fact.id, fact]));
  const mediaIds = new Set(input.media.map((file) => file.id));
  const drafts: QuestionDraft[] = [];

  for (const question of questions) {
    if (drafts.length >= request.count) break;

    const fact = facts.get(question.factId);
    if (!fact) continue;

    const draft = toDraft(question, fact, input, request, mediaIds, drafts.length);
    if (draft) drafts.push(draft);
  }

  return drafts;
}

function toDraft(
  candidate: ModelQuestion,
  fact: Fact,
  input: GenerationInput,
  request: QuestionRequest,
  mediaIds: ReadonlySet<number>,
  index: number,
): QuestionDraft | null {
  switch (request.mechanic) {
    case QUESTION_MECHANICS.multipleChoice:
      return clozeDraft(candidate, fact, request, index);
    case QUESTION_MECHANICS.trueOrMyth:
      return trueOrMythDraft(candidate, fact, request);
    case QUESTION_MECHANICS.guessByImage:
      return guessByImageDraft(candidate, fact, input, request, mediaIds, index);
    default:
      return null;
  }
}

function clozeDraft(
  candidate: ModelQuestion,
  fact: Fact,
  request: QuestionRequest,
  index: number,
): QuestionDraft | null {
  if (!candidate.prompt.includes(BLANK)) return null;

  const distractors = pickDistractors(candidate.answer, candidate.distractors);
  if (!distractors) return null;

  return {
    mechanic: QUESTION_MECHANICS.multipleChoice,
    prompt: withPrefix(candidate.prompt, PROMPTS.cloze),
    explanation: fact.snippet,
    sourceId: fact.sourceId,
    mediaId: null,
    difficulty: request.difficulty,
    provider: LLM_PROVIDERS.pollinations,
    options: arrangeOptions(candidate.answer, distractors, index),
  };
}

function trueOrMythDraft(
  candidate: ModelQuestion,
  fact: Fact,
  request: QuestionRequest,
): QuestionDraft | null {
  const truth = truthFromAnswer(candidate.answer);
  if (truth === null) return null;

  return {
    mechanic: QUESTION_MECHANICS.trueOrMyth,
    prompt: withPrefix(candidate.prompt, PROMPTS.trueOrMyth),
    explanation: fact.snippet,
    sourceId: fact.sourceId,
    mediaId: null,
    difficulty: request.difficulty,
    provider: LLM_PROVIDERS.pollinations,
    options: truthOptions(truth),
  };
}

function guessByImageDraft(
  candidate: ModelQuestion,
  fact: Fact,
  input: GenerationInput,
  request: QuestionRequest,
  mediaIds: ReadonlySet<number>,
  index: number,
): QuestionDraft | null {
  const mediaId = candidate.mediaId ?? null;
  if (mediaId === null || !mediaIds.has(mediaId)) return null;

  const distractors = pickDistractors(input.topicTitle, candidate.distractors, (name) =>
    namesAnotherTopic(name, input.topicTitle),
  );
  if (!distractors) return null;

  return {
    mechanic: QUESTION_MECHANICS.guessByImage,
    prompt: PROMPTS.guessByImage,
    explanation: fact.snippet,
    sourceId: fact.sourceId,
    mediaId,
    difficulty: request.difficulty,
    provider: LLM_PROVIDERS.pollinations,
    options: arrangeOptions(input.topicTitle, distractors, index),
  };
}

function truthFromAnswer(answer: string): boolean | null {
  const value = answer.toLowerCase();
  if (value === ANSWERS.true.toLowerCase()) return true;
  if (value === ANSWERS.myth.toLowerCase()) return false;
  return null;
}

/** Три разных неверных варианта, которые не повторяют ответ и проходят проверку вызывающего. */
function pickDistractors(
  answer: string,
  distractors: readonly string[],
  accept: (text: string) => boolean = () => true,
): string[] | null {
  const taken = new Set([answer.trim().toLowerCase()]);
  const picked: string[] = [];

  for (const raw of distractors) {
    const text = raw.trim();
    const key = text.toLowerCase();
    if (taken.has(key) || !accept(text)) continue;

    taken.add(key);
    picked.push(text);
    if (picked.length === RULES.distractors) return picked;
  }

  return null;
}

function withPrefix(text: string, prefix: string): string {
  const head = prefix.trimEnd();
  const rest = text.startsWith(head) ? text.slice(head.length).trimStart() : text;
  return `${prefix}${rest}`;
}

