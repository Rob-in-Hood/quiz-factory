import {
  ACCURACY_REJECTION_REASONS,
  QUESTION_MECHANICS,
  type AccuracyRejectionReason,
} from "../consts";
import { findNumbers, parseNumber } from "./distractors";
import { ANSWERS, PROMPTS } from "./providers/shared";
import type { GenerationInput, QuestionDraft, QuestionOptionDraft } from "./providers/types";

/** A question the gate turned away, with the rule it broke. */
export type RejectedQuestion = {
  question: QuestionDraft;
  reason: AccuracyRejectionReason;
};

export type AccuracyVerdict =
  | { accurate: true }
  | { accurate: false; reason: AccuracyRejectionReason };

/**
 * The accuracy gate shared by both providers: the source quote has to prove the question.
 * A cloze answer and every number of the prompt stand in the quote; a true statement is the
 * quote itself; a myth differs from the quote and takes its numbers from the material; a
 * guess-by-image question names the topic and shows a file of the gallery.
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

/** Drops the drafts the gate turned away; each dropped question keeps the rule it broke. */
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
    // The statement is the quote itself, so the numbers of the prompt are the quote's numbers.
    return quoteProves(draft.explanation, statement)
      ? { accurate: true }
      : refused(ACCURACY_REJECTION_REASONS.statement_not_in_quote);
  }

  if (quoteProves(draft.explanation, statement)) {
    return refused(ACCURACY_REJECTION_REASONS.myth_matches_quote);
  }
  // A myth swaps one value for another from the material: every number stays inside the material.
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

/** The prompt carries the label as a prefix; the statement behind it is what the quote proves. */
function statementOf(prompt: string): string {
  return prompt.startsWith(PROMPTS.trueOrMyth)
    ? prompt.slice(PROMPTS.trueOrMyth.length).trimStart()
    : prompt;
}

/** A quote proves a piece when it holds it: case, spacing and stress marks do not matter. */
function quoteProves(quote: string, piece: string): boolean {
  const needle = normalize(piece);
  if (needle.length === 0) return false;

  const value = numericValue(piece);
  if (value !== null) return numberValues(quote).includes(value);
  return normalize(quote).includes(needle);
}

/** Every number of a question stays inside the given material. */
function numbersStandIn(text: string, material: readonly string[]): boolean {
  const allowed = new Set(material.flatMap(numberValues));
  return numberValues(text).every((value) => allowed.has(value));
}

/** Counts compare by value: `2 702 951` and `2702951` are the same number. */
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

/** Case, spacing and stress marks do not change a name: `Супо́нев` and `супонев` are one word. */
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
