import {
  QUIZ_READINESS_RULES,
  QUIZ_VALIDATION_ISSUES,
  type LlmProvider,
  type QuestionMechanic,
  type QuestionOrigin,
  type QuestionState,
  type QuizGenerationState,
  type QuizReadiness,
  type QuizStrategy,
} from "./consts";

/** Части вопроса, которые читает проверка готовности: его источник и предложенные ответы. */
export type ReadinessQuestion = {
  id: number;
  sourceId: number | null;
  options: readonly { isCorrect: boolean }[];
};

/** Почему викторину нельзя пометить готовой: причина уровня викторины или вопрос, не прошедший проверку. */
export type QuizIssue =
  | { code: typeof QUIZ_VALIDATION_ISSUES.fewQuestions }
  | { code: typeof QUIZ_VALIDATION_ISSUES.unsourcedQuestion; questionId: number }
  | { code: typeof QUIZ_VALIDATION_ISSUES.answerCount; questionId: number };

/** Проверки готовности не пройдены: действие отказывается пометить викторину готовой и несёт список нарушений. */
export class QuizReadinessError extends Error {
  readonly issues: readonly QuizIssue[];

  constructor(issues: readonly QuizIssue[]) {
    super(`Quiz is not ready to publish: ${issues.map((issue) => issue.code).join(", ")}`);
    this.name = "QuizReadinessError";
    this.issues = issues;
  }
}

/** Истина, когда среди ответов ровно один верный вариант; иначе вопрос сломан. */
export function exactlyOneCorrect(options: readonly { isCorrect: boolean }[]): boolean {
  return options.filter((option) => option.isCorrect).length === 1;
}

/**
 * Проверки «готовности к публикации»: не меньше трёх вопросов, у каждого вопроса есть источник
 * и ровно один верный вариант. Пустой список значит, что викторину можно публиковать.
 */
export function validateQuiz(questions: readonly ReadinessQuestion[]): QuizIssue[] {
  const issues: QuizIssue[] = [];

  if (questions.length < QUIZ_READINESS_RULES.minQuestions) {
    issues.push({ code: QUIZ_VALIDATION_ISSUES.fewQuestions });
  }

  for (const question of questions) {
    if (question.sourceId === null) {
      issues.push({ code: QUIZ_VALIDATION_ISSUES.unsourcedQuestion, questionId: question.id });
    }
    if (!exactlyOneCorrect(question.options)) {
      issues.push({ code: QUIZ_VALIDATION_ISSUES.answerCount, questionId: question.id });
    }
  }

  return issues;
}

/** Источник, на который ссылается вопрос: ссылка, которую редактор показывает рядом с цитатой. */
export type EditorSource = {
  id: number;
  title: string;
  url: string;
};

/** Файл галереи, который показывает вопрос. */
export type EditorMedia = {
  id: number;
  filePageUrl: string;
  thumbUrl: string;
};

/** Один вариант ответа в том виде, в каком его правит редактор. */
export type EditorOption = {
  id: number;
  text: string;
  isCorrect: boolean;
};

/** Один вопрос в том виде, в каком его показывает редактор: правка формулировки и ответов, цитата из источника только для чтения. */
export type EditorQuestion = ReadinessQuestion & {
  position: number;
  mechanic: QuestionMechanic;
  prompt: string;
  /** Предложение статьи, которое подтверждает ответ; только для чтения, чтобы вопрос не разошёлся с источником. */
  quote: string | null;
  source: EditorSource | null;
  media: EditorMedia | null;
  difficulty: number;
  origin: QuestionOrigin;
  state: QuestionState;
  options: EditorOption[];
};

export type EditorQuizHeader = {
  id: number;
  title: string;
  strategy: QuizStrategy;
  difficulty: number;
  provider: LlmProvider;
  generationState: QuizGenerationState;
  readiness: QuizReadiness;
};

/** Страница редактора: викторина, её тема, её вопросы и проверки готовности. */
export type EditorQuiz = {
  quiz: EditorQuizHeader;
  topic: { id: number; title: string };
  questions: EditorQuestion[];
  issues: QuizIssue[];
};
