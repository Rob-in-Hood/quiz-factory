import {
  QUESTION_MECHANICS,
  QUESTION_ORIGINS,
  QUESTION_STATES,
  QUIZ_GENERATION_STATES,
  QUIZ_READINESS,
  QUIZ_SET_STATUSES,
  QUIZ_STRATEGIES,
  type LlmProvider,
  type QuestionMechanic,
  type QuestionOrigin,
  type QuestionState,
  type QuizGenerationState,
  type QuizReadiness,
  type QuizSetStatus,
  type QuizStrategy,
} from "../consts";
import { getDb } from "./client";
import {
  asNullableNumber,
  asNullableText,
  asNumber,
  asProvider,
  asText,
  requireRow,
  transaction,
} from "./sql";

const QUIZ_SET_COLUMNS = "id, topic_id, provider, status, created_at";

/** One generated set of five quizzes: who wrote it and how its run ended. */
export type QuizSet = {
  id: number;
  topicId: number;
  provider: LlmProvider;
  status: QuizSetStatus;
  createdAt: string;
};

/** A set starts pending, so a run that is still in flight is visible next to finished ones. */
export function createQuizSet(topicId: number, provider: LlmProvider, createdAt: string): QuizSet {
  const row = getDb()
    .prepare(
      `INSERT INTO quiz_sets (topic_id, provider, status, created_at)
       VALUES (?, ?, ?, ?)
       RETURNING ${QUIZ_SET_COLUMNS}`,
    )
    .get(topicId, provider, QUIZ_SET_STATUSES.pending, createdAt);
  return mapQuizSet(requireRow(row, `Quiz set was not saved for topic ${topicId}`));
}

export function setQuizSetStatus(id: number, status: QuizSetStatus): void {
  getDb().prepare("UPDATE quiz_sets SET status = ? WHERE id = ?").run(status, id);
}

/** Newest set first: the topic page shows the latest run on top. */
export function listQuizSets(topicId: number): QuizSet[] {
  return getDb()
    .prepare(`SELECT ${QUIZ_SET_COLUMNS} FROM quiz_sets WHERE topic_id = ? ORDER BY id DESC`)
    .all(topicId)
    .map(mapQuizSet);
}

const QUIZ_COLUMNS =
  "id, set_id, title, strategy, mechanic_mix, difficulty, generation_state, readiness, provider";

/** How many questions of each mechanic a quiz asks for; the hard quiz mixes three mechanics. */
export type MechanicMix = Partial<Record<QuestionMechanic, number>>;

/** One quiz of a set: what it asks for and the provider that wrote it. */
export type Quiz = {
  id: number;
  setId: number;
  title: string;
  strategy: QuizStrategy;
  mechanicMix: MechanicMix;
  difficulty: number;
  generationState: QuizGenerationState;
  readiness: QuizReadiness;
  provider: LlmProvider;
};

export type AnswerOptionInput = {
  text: string;
  mediaId: number | null;
  isCorrect: boolean;
};

/** A question as the generator leaves it: the quote and the source stay attached. */
export type QuestionInput = {
  mechanic: QuestionMechanic;
  prompt: string;
  explanation: string;
  sourceId: number;
  mediaId: number | null;
  difficulty: number;
  options: readonly AnswerOptionInput[];
};

export type QuizInput = {
  title: string;
  strategy: QuizStrategy;
  mechanicMix: MechanicMix;
  difficulty: number;
  provider: LlmProvider;
  questions: readonly QuestionInput[];
};

export type AnswerOption = AnswerOptionInput & {
  id: number;
  questionId: number;
  position: number;
};

/** A stored question with its options: the editor reads and changes the same shape. */
export type Question = {
  id: number;
  quizId: number;
  mechanic: QuestionMechanic;
  prompt: string;
  explanation: string | null;
  sourceId: number | null;
  mediaId: number | null;
  difficulty: number;
  origin: QuestionOrigin;
  state: QuestionState;
  position: number;
  options: AnswerOption[];
};

/** Saves one quiz with its questions and options; the order they came in becomes their position. */
export function saveQuiz(setId: number, quiz: QuizInput): Quiz {
  return transaction(() => {
    const db = getDb();
    const row = db
      .prepare(
        `INSERT INTO quizzes (set_id, title, strategy, mechanic_mix, difficulty, provider)
         VALUES (?, ?, ?, ?, ?, ?)
         RETURNING ${QUIZ_COLUMNS}`,
      )
      .get(
        setId,
        quiz.title,
        quiz.strategy,
        JSON.stringify(quiz.mechanicMix),
        quiz.difficulty,
        quiz.provider,
      );
    const saved = mapQuiz(requireRow(row, `Quiz was not saved: ${quiz.title}`));

    const questionStatement = db.prepare(
      `INSERT INTO questions
         (quiz_id, mechanic, prompt, explanation, source_id, media_id, difficulty, origin, state, position)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING id`,
    );
    const optionStatement = db.prepare(
      `INSERT INTO answer_options (question_id, text, media_id, is_correct, position)
       VALUES (?, ?, ?, ?, ?)`,
    );

    quiz.questions.forEach((question, position) => {
      const questionRow = questionStatement.get(
        saved.id,
        question.mechanic,
        question.prompt,
        question.explanation,
        question.sourceId,
        question.mediaId,
        question.difficulty,
        QUESTION_ORIGINS.generated,
        QUESTION_STATES.generated,
        position,
      );
      const questionId = asNumber(
        requireRow(questionRow, `Question was not saved: ${question.prompt}`).id,
      );

      question.options.forEach((option, place) => {
        optionStatement.run(
          questionId,
          option.text,
          option.mediaId,
          option.isCorrect ? 1 : 0,
          place,
        );
      });
    });

    return saved;
  });
}

/** The quizzes of a set in the order they were built. */
export function listQuizzes(setId: number): Quiz[] {
  return getDb()
    .prepare(`SELECT ${QUIZ_COLUMNS} FROM quizzes WHERE set_id = ? ORDER BY id`)
    .all(setId)
    .map(mapQuiz);
}

const QUESTION_COLUMNS =
  "id, quiz_id, mechanic, prompt, explanation, source_id, media_id, difficulty, origin, state, position";

/** Questions with their options in the order they are asked. */
export function listQuestions(quizId: number): Question[] {
  const db = getDb();
  const questions = db
    .prepare(`SELECT ${QUESTION_COLUMNS} FROM questions WHERE quiz_id = ? ORDER BY position`)
    .all(quizId);
  const options = db
    .prepare(
      `SELECT o.id, o.question_id, o.text, o.media_id, o.is_correct, o.position
         FROM answer_options o
         JOIN questions q ON q.id = o.question_id
        WHERE q.quiz_id = ?
        ORDER BY o.question_id, o.position`,
    )
    .all(quizId);

  const byQuestion = new Map<number, AnswerOption[]>();
  for (const row of options) {
    const option = mapOption(row);
    const list = byQuestion.get(option.questionId);
    if (list) list.push(option);
    else byQuestion.set(option.questionId, [option]);
  }

  return questions.map((row) => {
    const question = mapQuestion(row);
    return { ...question, options: byQuestion.get(question.id) ?? [] };
  });
}


/** How many questions a quiz holds: the topic list shows the count and the editor validates it. */
export function countQuestions(quizId: number): number {
  const row = getDb()
    .prepare("SELECT COUNT(*) AS total FROM questions WHERE quiz_id = ?")
    .get(quizId);
  return asNumber(requireRow(row, `Question count was not read for quiz ${quizId}`).total);
}

function mapQuizSet(row: Record<string, unknown>): QuizSet {
  return {
    id: asNumber(row.id),
    topicId: asNumber(row.topic_id),
    provider: asProvider(row.provider),
    status: asQuizSetStatus(row.status),
    createdAt: asText(row.created_at),
  };
}

function mapQuiz(row: Record<string, unknown>): Quiz {
  return {
    id: asNumber(row.id),
    setId: asNumber(row.set_id),
    title: asText(row.title),
    strategy: asQuizStrategy(row.strategy),
    mechanicMix: asMechanicMix(row.mechanic_mix),
    difficulty: asNumber(row.difficulty),
    generationState: asQuizGenerationState(row.generation_state),
    readiness: asQuizReadiness(row.readiness),
    provider: asProvider(row.provider),
  };
}

function mapQuestion(row: Record<string, unknown>): Omit<Question, "options"> {
  return {
    id: asNumber(row.id),
    quizId: asNumber(row.quiz_id),
    mechanic: asQuestionMechanic(row.mechanic),
    prompt: asText(row.prompt),
    explanation: asNullableText(row.explanation),
    sourceId: asNullableNumber(row.source_id),
    mediaId: asNullableNumber(row.media_id),
    difficulty: asNumber(row.difficulty),
    origin: asQuestionOrigin(row.origin),
    state: asQuestionState(row.state),
    position: asNumber(row.position),
  };
}

function mapOption(row: Record<string, unknown>): AnswerOption {
  return {
    id: asNumber(row.id),
    questionId: asNumber(row.question_id),
    text: asText(row.text),
    mediaId: asNullableNumber(row.media_id),
    isCorrect: asNumber(row.is_correct) === 1,
    position: asNumber(row.position),
  };
}

function asMechanicMix(value: unknown): MechanicMix {
  const parsed: unknown = JSON.parse(asText(value));
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new TypeError("mechanic_mix must hold a JSON object");
  }

  const mix: MechanicMix = {};
  for (const [key, count] of Object.entries(parsed)) {
    mix[asQuestionMechanic(key)] = asNumber(count);
  }
  return mix;
}

function asQuizSetStatus(value: unknown): QuizSetStatus {
  const status = asText(value);
  if (
    status !== QUIZ_SET_STATUSES.pending &&
    status !== QUIZ_SET_STATUSES.ready &&
    status !== QUIZ_SET_STATUSES.failed
  ) {
    throw new TypeError(`Unknown quiz set status: ${status}`);
  }
  return status;
}

function asQuizStrategy(value: unknown): QuizStrategy {
  const strategy = asText(value);
  if (
    strategy !== QUIZ_STRATEGIES.guessByImage &&
    strategy !== QUIZ_STRATEGIES.leadFacts &&
    strategy !== QUIZ_STRATEGIES.clozeNumbers &&
    strategy !== QUIZ_STRATEGIES.trueOrMyth &&
    strategy !== QUIZ_STRATEGIES.mixed
  ) {
    throw new TypeError(`Unknown quiz strategy: ${strategy}`);
  }
  return strategy;
}

function asQuizGenerationState(value: unknown): QuizGenerationState {
  const state = asText(value);
  if (state !== QUIZ_GENERATION_STATES.generated && state !== QUIZ_GENERATION_STATES.edited) {
    throw new TypeError(`Unknown quiz generation state: ${state}`);
  }
  return state;
}

function asQuizReadiness(value: unknown): QuizReadiness {
  const readiness = asText(value);
  if (readiness !== QUIZ_READINESS.draft && readiness !== QUIZ_READINESS.ready) {
    throw new TypeError(`Unknown quiz readiness: ${readiness}`);
  }
  return readiness;
}

function asQuestionMechanic(value: unknown): QuestionMechanic {
  const mechanic = asText(value);
  if (
    mechanic !== QUESTION_MECHANICS.multipleChoice &&
    mechanic !== QUESTION_MECHANICS.guessByImage &&
    mechanic !== QUESTION_MECHANICS.trueOrMyth
  ) {
    throw new TypeError(`Unknown mechanic: ${mechanic}`);
  }
  return mechanic;
}

function asQuestionOrigin(value: unknown): QuestionOrigin {
  const origin = asText(value);
  if (origin !== QUESTION_ORIGINS.generated && origin !== QUESTION_ORIGINS.editor) {
    throw new TypeError(`Unknown question origin: ${origin}`);
  }
  return origin;
}

function asQuestionState(value: unknown): QuestionState {
  const state = asText(value);
  if (state !== QUESTION_STATES.generated && state !== QUESTION_STATES.edited) {
    throw new TypeError(`Unknown question state: ${state}`);
  }
  return state;
}

