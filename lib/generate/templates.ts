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
 * A quiz of the set: the row it becomes and the provider calls it takes. One part is one
 * provider call, so the hard quiz asks for its three mechanics separately.
 */
export type QuizTemplate = {
  strategy: QuizStrategy;
  title: string;
  /** The scale every question uses: 1 easy, 2 medium, 3 hard. */
  difficulty: number;
  parts: readonly QuestionRequest[];
};

/** The five quizzes one run builds: an image guess, a lead warm-up, numbers and dates, myth, hard mixed. */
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

/** How many questions of each mechanic the quiz asks for: the `mechanic_mix` column. */
export function mechanicMix(template: QuizTemplate): MechanicMix {
  const mix: MechanicMix = {};
  for (const part of template.parts) {
    mix[part.mechanic] = (mix[part.mechanic] ?? 0) + part.count;
  }
  return mix;
}
