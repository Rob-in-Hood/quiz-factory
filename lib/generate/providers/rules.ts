import { FACT_SECTIONS, LLM_PROVIDERS, QUESTION_MECHANICS, RULES } from "../../consts";
import type { Fact } from "../../db/repo";
import {
  blankQuote,
  collectClozeCandidates,
  collectNames,
  findClozeToken,
  replaceToken,
} from "../distractors";
import { filterAccurate } from "../gate";
import { PROMPTS, arrangeOptions, selectFacts, truthOptions } from "./shared";
import type { GenerationInput, QuestionDraft, QuestionRequest } from "./types";

/** Провайдер правил: вопросы берутся из сохранённых фактов и файлов, без сети и без модели. */
export function generateWithRules(
  input: GenerationInput,
  request: QuestionRequest,
): QuestionDraft[] {
  const { kept, rejected } = filterAccurate(rulesQuestions(input, request), input);
  for (const item of rejected) {
    console.warn(`[rules] question rejected: ${item.reason}`);
  }
  return kept;
}

function rulesQuestions(input: GenerationInput, request: QuestionRequest): QuestionDraft[] {
  switch (request.mechanic) {
    case QUESTION_MECHANICS.multipleChoice:
      return clozeQuestions(input, request);
    case QUESTION_MECHANICS.trueOrMyth:
      return trueOrMythQuestions(input, request);
    case QUESTION_MECHANICS.guessByImage:
      return guessByImageQuestions(input, request);
    default:
      throw new TypeError(`Unknown mechanic: ${String(request.mechanic)}`);
  }
}

/** Пропуск: год, число, название в кавычках или имя вырезается из факта и становится ответом. */
export function clozeQuestions(input: GenerationInput, request: QuestionRequest): QuestionDraft[] {
  const drafts: QuestionDraft[] = [];

  for (const fact of selectFacts(input.facts, request)) {
    if (drafts.length >= request.count) break;

    const token = findClozeToken(fact);
    if (!token) continue;

    const distractors = collectClozeCandidates(
      input.facts,
      token.kind,
      token.text,
      RULES.distractors,
    );
    if (distractors.length < RULES.distractors) continue;

    drafts.push({
      mechanic: QUESTION_MECHANICS.multipleChoice,
      prompt: `${PROMPTS.cloze}${blankQuote(fact.text, token)}`,
      explanation: fact.snippet,
      sourceId: fact.sourceId,
      mediaId: null,
      difficulty: request.difficulty,
      provider: LLM_PROVIDERS.rules,
      options: arrangeOptions(token.text, distractors, drafts.length),
    });
  }

  return drafts;
}

/** Верно или миф: факты чередуются, и каждый второй получает значение из другого факта того же типа. */
export function trueOrMythQuestions(
  input: GenerationInput,
  request: QuestionRequest,
): QuestionDraft[] {
  const drafts: QuestionDraft[] = [];

  for (const fact of selectFacts(input.facts, request)) {
    if (drafts.length >= request.count) break;

    const truth = drafts.length % 2 === 0;
    const statement = truth ? fact.text : buildMyth(fact, input.facts);
    if (statement === null) continue;

    drafts.push({
      mechanic: QUESTION_MECHANICS.trueOrMyth,
      prompt: `${PROMPTS.trueOrMyth}${statement}`,
      explanation: fact.snippet,
      sourceId: fact.sourceId,
      mediaId: null,
      difficulty: request.difficulty,
      provider: LLM_PROVIDERS.rules,
      options: truthOptions(truth),
    });
  }

  return drafts;
}

/** Угадай по картинке: сохранённый файл спрашивает свою тему, а остальные варианты — имена из статьи. */
export function guessByImageQuestions(
  input: GenerationInput,
  request: QuestionRequest,
): QuestionDraft[] {
  const quote = subjectQuote(input.facts);
  if (!quote) return [];

  const names = collectNames(input.facts, input.topicTitle, RULES.distractors);
  if (names.length < RULES.distractors) return [];

  const drafts: QuestionDraft[] = [];
  for (const file of input.media) {
    if (drafts.length >= request.count) break;

    drafts.push({
      mechanic: QUESTION_MECHANICS.guessByImage,
      prompt: PROMPTS.guessByImage,
      explanation: quote.snippet,
      sourceId: quote.sourceId,
      mediaId: file.id,
      difficulty: request.difficulty,
      provider: LLM_PROVIDERS.rules,
      options: arrangeOptions(input.topicTitle, names, drafts.length),
    });
  }

  return drafts;
}

/** Миф сохраняет предложение и заменяет одно значение другим того же типа из материала. */
function buildMyth(fact: Fact, material: readonly Fact[]): string | null {
  const token = findClozeToken(fact);
  if (!token) return null;

  const [replacement] = collectClozeCandidates(material, token.kind, token.text, 1);
  return replacement === undefined ? null : replaceToken(fact.text, token, replacement);
}

/** Предложение лида — цитата, которая подтверждает тему; факт из основной части — запасной вариант. */
function subjectQuote(facts: readonly Fact[]): Fact | null {
  return facts.find((fact) => fact.section === FACT_SECTIONS.lead) ?? facts[0] ?? null;
}
