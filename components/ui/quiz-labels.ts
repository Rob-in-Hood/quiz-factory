import {
  LLM_PROVIDERS,
  QUESTION_MECHANICS,
  QUIZ_READINESS,
  QUIZ_STRATEGIES,
  type LlmProvider,
  type QuestionMechanic,
  type QuizReadiness,
  type QuizStrategy,
} from "../../lib/consts";

/** Подписи, общие для страницы темы и редактора, чтобы одна викторина читалась одинаково там и там. */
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

const FLAT_SCORING_RULE = "1 балл за каждый верный ответ.";

/** Правило начисления каждой стратегии викторины в том виде, как его печатает экран результата. */
export const SCORING_RULE_LABELS: Record<QuizStrategy, string> = {
  [QUIZ_STRATEGIES.guessByImage]: FLAT_SCORING_RULE,
  [QUIZ_STRATEGIES.leadFacts]: FLAT_SCORING_RULE,
  [QUIZ_STRATEGIES.clozeNumbers]: FLAT_SCORING_RULE,
  [QUIZ_STRATEGIES.trueOrMyth]: FLAT_SCORING_RULE,
  [QUIZ_STRATEGIES.mixed]: "1 балл за верный ответ и ещё 0,5, если вопрос сложнее текущей цели.",
};
