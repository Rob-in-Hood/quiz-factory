import type { Fact } from "../../db/repo";
import type { QuestionOptionDraft, QuestionRequest } from "./types";

/** Copy of the generated questions: the interface speaks Russian. */
export const PROMPTS = {
  cloze: "Заполните пропуск: ",
  trueOrMyth: "Верно или миф: ",
  guessByImage: "Что это за тема?",
} as const;

export const ANSWERS = {
  true: "Верно",
  myth: "Миф",
} as const;

/** Only the facts a request allows: its section and its fact types. */
export function selectFacts(facts: readonly Fact[], request: QuestionRequest): Fact[] {
  return facts.filter(
    (fact) =>
      (request.section === undefined || fact.section === request.section) &&
      (request.factTypes === undefined || request.factTypes.includes(fact.factType)),
  );
}

/** The correct option moves from place to place, so the answer never sits in the same slot. */
export function arrangeOptions(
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

/** True-or-myth always offers the same two labels, so a model never invents its own. */
export function truthOptions(truth: boolean): QuestionOptionDraft[] {
  return [
    { text: ANSWERS.true, mediaId: null, isCorrect: truth },
    { text: ANSWERS.myth, mediaId: null, isCorrect: !truth },
  ];
}
