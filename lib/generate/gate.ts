import {
  ACCURACY_REJECTION_REASONS,
  QUESTION_MECHANICS,
  type AccuracyRejectionReason,
} from "../consts";
import { findNumbers, parseNumber } from "./distractors";
import { ANSWERS, PROMPTS } from "./providers/shared";
import type { GenerationInput, QuestionDraft, QuestionOptionDraft } from "./providers/types";

/** Вопрос, который ворота отклонили, вместе с нарушенным правилом. */
export type RejectedQuestion = {
  question: QuestionDraft;
  reason: AccuracyRejectionReason;
};

export type AccuracyVerdict =
  | { accurate: true }
  | { accurate: false; reason: AccuracyRejectionReason };

/**
 * Ворота точности, общие для обоих провайдеров: цитата из источника должна подтверждать вопрос.
 * Ответ с пропуском и каждое число из формулировки стоят в цитате; верное утверждение — это сама
 * цитата; миф отличается от цитаты и берёт числа из материала; вопрос «угадай по картинке»
 * называет тему и показывает файл из галереи.
 */
export function checkAccuracy(draft: QuestionDraft, input: GenerationInput): AccuracyVerdict {
  const answer = singleAnswer(draft);
  if (answer === null) return refused(ACCURACY_REJECTION_REASONS.no_single_answer);

  switch (draft.mechanic) {
    case QUESTION_MECHANICS.multipleChoice:
      return checkCloze(draft, answer);
    case QUESTION_MECHANICS.trueOrMyth:
      return checkTrueOrMyth(draft, answer, input);
    case QUESTION_MECHANICS.guessByImage:
      return checkGuessByImage(draft, answer, input);
    default:
      throw new TypeError(`Unknown mechanic: ${String(draft.mechanic)}`);
  }
}

/** Отбрасывает черновики, не прошедшие ворота; каждый отброшенный вопрос хранит нарушенное правило. */
export function filterAccurate(
  questions: readonly QuestionDraft[],
  input: GenerationInput,
): { kept: QuestionDraft[]; rejected: RejectedQuestion[] } {
  const kept: QuestionDraft[] = [];
  const rejected: RejectedQuestion[] = [];

  for (const question of questions) {
    const verdict = checkAccuracy(question, input);
    if (verdict.accurate) kept.push(question);
    else rejected.push({ question, reason: verdict.reason });
  }

  return { kept, rejected };
}

function checkCloze(draft: QuestionDraft, answer: QuestionOptionDraft): AccuracyVerdict {
  if (!quoteProves(draft.explanation, answer.text)) {
    return refused(ACCURACY_REJECTION_REASONS.answer_not_in_quote);
  }
  return numbersStandIn(draft.prompt, [draft.explanation])
    ? { accurate: true }
    : refused(ACCURACY_REJECTION_REASONS.number_not_in_quote);
}

function checkTrueOrMyth(
  draft: QuestionDraft,
  answer: QuestionOptionDraft,
  input: GenerationInput,
): AccuracyVerdict {
  const truth = truthOf(answer.text);
  if (truth === null) return refused(ACCURACY_REJECTION_REASONS.unknown_truth_label);

  const statement = statementOf(draft.prompt);
  if (truth) {
    // Утверждение — это сама цитата, поэтому числа из формулировки и есть числа цитаты.
    return quoteProves(draft.explanation, statement)
      ? { accurate: true }
      : refused(ACCURACY_REJECTION_REASONS.statement_not_in_quote);
  }

  if (quoteProves(draft.explanation, statement)) {
    return refused(ACCURACY_REJECTION_REASONS.myth_matches_quote);
  }
  // Миф заменяет одно значение другим из материала: каждое число остаётся внутри материала.
  const material = [draft.explanation, ...input.facts.map((fact) => fact.text)];
  return numbersStandIn(statement, material)
    ? { accurate: true }
    : refused(ACCURACY_REJECTION_REASONS.number_not_in_material);
}

function checkGuessByImage(
  draft: QuestionDraft,
  answer: QuestionOptionDraft,
  input: GenerationInput,
): AccuracyVerdict {
  if (normalize(answer.text) !== normalize(input.topicTitle)) {
    return refused(ACCURACY_REJECTION_REASONS.answer_not_topic);
  }
  if (draft.mediaId === null || !input.media.some((file) => file.id === draft.mediaId)) {
    return refused(ACCURACY_REJECTION_REASONS.media_not_in_gallery);
  }
  return numbersStandIn(draft.prompt, [draft.explanation])
    ? { accurate: true }
    : refused(ACCURACY_REJECTION_REASONS.number_not_in_quote);
}

function singleAnswer(draft: QuestionDraft): QuestionOptionDraft | null {
  const correct = draft.options.filter((option) => option.isCorrect);
  return correct.length === 1 ? correct[0] : null;
}

function truthOf(label: string): boolean | null {
  if (label === ANSWERS.true) return true;
  if (label === ANSWERS.myth) return false;
  return null;
}

/** Формулировка несёт метку как префикс; утверждение за ней — то, что подтверждает цитата. */
function statementOf(prompt: string): string {
  return prompt.startsWith(PROMPTS.trueOrMyth)
    ? prompt.slice(PROMPTS.trueOrMyth.length).trimStart()
    : prompt;
}

/** Цитата подтверждает фрагмент, когда содержит его: регистр, пробелы и знаки ударения не важны. */
function quoteProves(quote: string, piece: string): boolean {
  const needle = normalize(piece);
  if (needle.length === 0) return false;

  const value = numericValue(piece);
  if (value !== null) return numberValues(quote).includes(value);
  return normalize(quote).includes(needle);
}

/** Каждое число вопроса остаётся внутри данного материала. */
function numbersStandIn(text: string, material: readonly string[]): boolean {
  const allowed = new Set(material.flatMap(numberValues));
  return numberValues(text).every((value) => allowed.has(value));
}

/** Числа сравниваются по значению: `2 702 951` и `2702951` — одно и то же число. */
function numberValues(text: string): number[] {
  return findNumbers(text).flatMap((raw) => {
    const value = numericValue(raw);
    return value === null ? [] : [value];
  });
}

function numericValue(text: string): number | null {
  const value = parseNumber(text);
  return value !== null && /\d/.test(text) ? value : null;
}

/** Регистр, пробелы и знаки ударения не меняют имя: `Супо́нев` и `супонев` — одно слово. */
function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function refused(reason: AccuracyRejectionReason): AccuracyVerdict {
  return { accurate: false, reason };
}
