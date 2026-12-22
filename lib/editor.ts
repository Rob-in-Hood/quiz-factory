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

/** The parts of a question readiness reads: its source and the answers it offers. */
export type ReadinessQuestion = {
  id: number;
  sourceId: number | null;
  options: readonly { isCorrect: boolean }[];
};

/** Why a quiz cannot be marked ready: a quiz-level reason or the question that failed a check. */
export type QuizIssue =
  | { code: typeof QUIZ_VALIDATION_ISSUES.fewQuestions }
  | { code: typeof QUIZ_VALIDATION_ISSUES.unsourcedQuestion; questionId: number }
  | { code: typeof QUIZ_VALIDATION_ISSUES.answerCount; questionId: number };

/** Readiness checks failed: the action refuses to mark the quiz ready and carries the issues. */
export class QuizReadinessError extends Error {
  readonly issues: readonly QuizIssue[];

  constructor(issues: readonly QuizIssue[]) {
    super(`Quiz is not ready to publish: ${issues.map((issue) => issue.code).join(", ")}`);
    this.name = "QuizReadinessError";
    this.issues = issues;
  }
}

/** True when the answers offer exactly one correct option; a question is broken otherwise. */
export function exactlyOneCorrect(options: readonly { isCorrect: boolean }[]): boolean {
  return options.filter((option) => option.isCorrect).length === 1;
}

/**
 * The checks «ready to publish» runs: at least three questions, every question sourced,
 * and exactly one correct option per question. An empty list means the quiz may be published.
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

/** A source a question cites: the link the editor shows next to the quote. */
export type EditorSource = {
  id: number;
  title: string;
  url: string;
};

/** A gallery file a question shows. */
export type EditorMedia = {
  id: number;
  filePageUrl: string;
  thumbUrl: string;
};

/** One answer option as the editor edits it. */
export type EditorOption = {
  id: number;
  text: string;
  isCorrect: boolean;
};

/** One question as the editor shows it: editable wording and answers, read-only source quote. */
export type EditorQuestion = ReadinessQuestion & {
  position: number;
  mechanic: QuestionMechanic;
  prompt: string;
  /** The article sentence that proves the answer; read-only, so a question cannot drift from its source. */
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

/** The editor page: the quiz, its topic, its questions and the checks readiness will run. */
export type EditorQuiz = {
  quiz: EditorQuizHeader;
  topic: { id: number; title: string };
  questions: EditorQuestion[];
  issues: QuizIssue[];
};
