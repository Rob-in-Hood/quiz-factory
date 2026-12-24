import type { Fact } from "../../db/repo";
import type { QuestionOptionDraft, QuestionRequest } from "./types";

/** Тексты сгенерированных вопросов: интерфейс говорит по-русски. */
export const PROMPTS = {
  cloze: "Заполните пропуск: ",
  trueOrMyth: "Верно или миф: ",
  guessByImage: "Что это за тема?",
} as const;

export const ANSWERS = {
  true: "Верно",
  myth: "Миф",
} as const;

/** Только факты, которые разрешает запрос: его раздел и его типы фактов. */
export function selectFacts(facts: readonly Fact[], request: QuestionRequest): Fact[] {
  return facts.filter(
    (fact) =>
      (request.section === undefined || fact.section === request.section) &&
      (request.factTypes === undefined || request.factTypes.includes(fact.factType)),
  );
}

/** Верный вариант переезжает с места на место, поэтому ответ никогда не стоит в одном и том же слоте. */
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

/** «Верно или миф» всегда предлагает две одни и те же метки, поэтому модель не придумывает свои. */
export function truthOptions(truth: boolean): QuestionOptionDraft[] {
  return [
    { text: ANSWERS.true, mediaId: null, isCorrect: truth },
    { text: ANSWERS.myth, mediaId: null, isCorrect: !truth },
  ];
}
