import {
  LLM_PROVIDERS,
  QUESTION_MECHANICS,
  QUIZ_READINESS,
  type LlmProvider,
  type QuestionMechanic,
  type QuizReadiness,
} from "../../lib/consts";

/** Labels shared by the topic screen and the editor, so one quiz reads the same on both. */
export const MECHANIC_LABELS: Record<QuestionMechanic, string> = {
  [QUESTION_MECHANICS.multipleChoice]: "выбор ответа",
  [QUESTION_MECHANICS.guessByImage]: "угадай по картинке",
  [QUESTION_MECHANICS.trueOrMyth]: "правда или миф",
};

export const PROVIDER_LABELS: Record<LlmProvider, string> = {
  [LLM_PROVIDERS.pollinations]: "написано ИИ",
  [LLM_PROVIDERS.rules]: "написано правилами",
};

export const READINESS_LABELS: Record<QuizReadiness, string> = {
  [QUIZ_READINESS.draft]: "черновик",
  [QUIZ_READINESS.ready]: "готов к публикации",
};

export const DIFFICULTY_LABELS: Record<number, string> = { 1: "лёгкая", 2: "средняя", 3: "сложная" };
