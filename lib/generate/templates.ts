import {
  FACT_SECTIONS,
  FACT_TYPES,
  QUESTION_MECHANICS,
  QUIZ_STRATEGIES,
  RULES,
  type QuizStrategy,
} from "../consts";
import type { MechanicMix } from "../db/repo";
import type { QuestionRequest } from "./providers/types";

/**
 * Викторина набора: строка, которой она станет, и вызовы провайдера, которые ей нужны. Одна
 * часть — один вызов провайдера, поэтому сложная викторина запрашивает три механики по отдельности.
 */
export type QuizTemplate = {
  strategy: QuizStrategy;
  title: string;
  /** Шкала, общая для всех вопросов: 1 — легко, 2 — средне, 3 — сложно. */
  difficulty: number;
  parts: readonly QuestionRequest[];
};

/** Пять викторин одного запуска: «угадай по картинке», разминка по лиду, цифры и даты, миф, сложная смешанная. */
export const QUIZ_TEMPLATES: readonly QuizTemplate[] = [
  {
    strategy: QUIZ_STRATEGIES.guessByImage,
    title: "Что это за тема?",
    difficulty: 1,
    parts: [
      {
        mechanic: QUESTION_MECHANICS.guessByImage,
        count: RULES.questionsPerQuiz,
        difficulty: 1,
      },
    ],
  },
  {
    strategy: QUIZ_STRATEGIES.leadFacts,
    title: "Разминка",
    difficulty: 1,
    parts: [
      {
        mechanic: QUESTION_MECHANICS.multipleChoice,
        count: RULES.questionsPerQuiz,
        difficulty: 1,
        section: FACT_SECTIONS.lead,
      },
    ],
  },
  {
    strategy: QUIZ_STRATEGIES.clozeNumbers,
    title: "Цифры и даты",
    difficulty: 2,
    parts: [
      {
        mechanic: QUESTION_MECHANICS.multipleChoice,
        count: RULES.questionsPerQuiz,
        difficulty: 2,
        factTypes: [FACT_TYPES.date, FACT_TYPES.number],
      },
    ],
  },
  {
    strategy: QUIZ_STRATEGIES.trueOrMyth,
    title: "Верно или миф",
    difficulty: 2,
    parts: [
      {
        mechanic: QUESTION_MECHANICS.trueOrMyth,
        count: RULES.questionsPerQuiz,
        difficulty: 2,
      },
    ],
  },
  {
    strategy: QUIZ_STRATEGIES.mixed,
    title: "Хардкор",
    difficulty: 3,
    parts: [
      { mechanic: QUESTION_MECHANICS.multipleChoice, count: 2, difficulty: 3 },
      { mechanic: QUESTION_MECHANICS.trueOrMyth, count: 2, difficulty: 3 },
      { mechanic: QUESTION_MECHANICS.guessByImage, count: 1, difficulty: 3 },
    ],
  },
];

/** Сколько вопросов каждой механики просит викторина: столбец `mechanic_mix`. */
export function mechanicMix(template: QuizTemplate): MechanicMix {
  const mix: MechanicMix = {};
  for (const part of template.parts) {
    mix[part.mechanic] = (mix[part.mechanic] ?? 0) + part.count;
  }
  return mix;
}
