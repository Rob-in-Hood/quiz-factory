import { FACT_SECTIONS, QUESTION_MECHANICS, RULES } from "../../consts";
import type { Fact } from "../../db/repo";
import {
  blankQuote,
  collectClozeCandidates,
  collectNames,
  findClozeToken,
  replaceToken,
} from "../distractors";
import type {
  GenerationInput,
  QuestionDraft,
  QuestionOptionDraft,
  QuestionRequest,
} from "./types";

/** Copy of the generated questions: the interface speaks Russian. */
const PROMPTS = {
  cloze: "Заполните пропуск: ",
  trueOrMyth: "Верно или миф: ",
  guessByImage: "Что это за тема?",
} as const;

const ANSWERS = {
  true: "Верно",
  myth: "Миф",
} as const;

/** Rules provider: questions come from the stored facts and files, with no network and no model. */
export function generateWithRules(
  input: GenerationInput,
  request: QuestionRequest,
): QuestionDraft[] {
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

/** Cloze: a year, a count, a quoted title or a name is cut out of a fact and becomes the answer. */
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
      options: arrangeOptions(token.text, distractors, drafts.length),
    });
  }

  return drafts;
}

/** True or myth: facts alternate, and every second one gets a value from another fact of its type. */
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
      options: truthOptions(truth),
    });
  }

  return drafts;
}

/** Guess by image: a stored file asks for its topic, and the other options are names of the article. */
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
      options: arrangeOptions(input.topicTitle, names, drafts.length),
    });
  }

  return drafts;
}

function selectFacts(facts: readonly Fact[], request: QuestionRequest): Fact[] {
  return facts.filter(
    (fact) =>
      (request.section === undefined || fact.section === request.section) &&
      (request.factTypes === undefined || request.factTypes.includes(fact.factType)),
  );
}

/** A myth keeps the sentence and swaps one value for another of the same type from the material. */
function buildMyth(fact: Fact, material: readonly Fact[]): string | null {
  const token = findClozeToken(fact);
  if (!token) return null;

  const [replacement] = collectClozeCandidates(material, token.kind, token.text, 1);
  return replacement === undefined ? null : replaceToken(fact.text, token, replacement);
}

function truthOptions(truth: boolean): QuestionOptionDraft[] {
  return [
    { text: ANSWERS.true, mediaId: null, isCorrect: truth },
    { text: ANSWERS.myth, mediaId: null, isCorrect: !truth },
  ];
}

/** The correct option moves from place to place, so the answer never sits in the same slot. */
function arrangeOptions(
  correct: string,
  distractors: readonly string[],
  index: number,
): QuestionOptionDraft[] {
  const position = index % (distractors.length + 1);
  const texts = [...distractors];
  texts.splice(position, 0, correct);

  return texts.map((text, place) => ({
    text,
    mediaId: null,
    isCorrect: place === position,
  }));
}

/** The lead sentence is the quote that proves the topic; a body fact is the fallback. */
function subjectQuote(facts: readonly Fact[]): Fact | null {
  return facts.find((fact) => fact.section === FACT_SECTIONS.lead) ?? facts[0] ?? null;
}
