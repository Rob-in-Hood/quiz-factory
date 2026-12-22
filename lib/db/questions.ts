import {
  QUESTION_ORIGINS,
  QUESTION_STATES,
  QUIZ_GENERATION_STATES,
  QUIZ_READINESS,
  type QuestionMechanic,
  type QuestionOrigin,
  type QuestionState,
} from "../consts";
import { getDb } from "./client";
import {
  asNullableNumber,
  asNullableText,
  asNumber,
  asQuestionMechanic,
  asText,
  requireRow,
  transaction,
} from "./sql";

const QUESTION_COLUMNS =
  "id, quiz_id, mechanic, prompt, explanation, source_id, media_id, difficulty, origin, state, position";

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

/** One answer option as an editor saves it: the text and whether it is the correct answer. */
export type AnswerOptionEdit = {
  id: number;
  text: string;
  isCorrect: boolean;
};

/** What an editor may change: the wording of the question and its answers, never the source quote. */
export type QuestionEdit = {
  prompt: string;
  options: readonly AnswerOptionEdit[];
};

/** The saved question and whether the save changed anything, so a no-op edit keeps `state`. */
export type QuestionEditResult = {
  question: Question;
  changed: boolean;
};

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

/**
 * Saves an editor's change to one question. A real change marks the question and its quiz edited
 * and returns the quiz to draft: a checked quiz changed, so it needs a new readiness check.
 */
export function updateQuestion(questionId: number, edit: QuestionEdit): QuestionEditResult {
  return transaction(() => {
    const db = getDb();
    const storedRow = db
      .prepare(`SELECT ${QUESTION_COLUMNS} FROM questions WHERE id = ?`)
      .get(questionId);
    const question = mapQuestion(requireRow(storedRow, `Question not found: ${questionId}`));
    const storedOptions = listOptions(questionId);

    // The editor sends the whole list: an option of another question must not be written.
    const byId = new Map(storedOptions.map((option) => [option.id, option]));
    const matches =
      edit.options.length === storedOptions.length &&
      edit.options.every((option) => byId.has(option.id));
    if (!matches) {
      throw new Error(`Question ${questionId} options do not match the stored ones`);
    }

    const changed =
      edit.prompt !== question.prompt ||
      edit.options.some((option) => {
        const before = byId.get(option.id);
        return (
          before === undefined ||
          before.text !== option.text ||
          before.isCorrect !== option.isCorrect
        );
      });
    if (!changed) {
      return { question: { ...question, options: storedOptions }, changed: false };
    }

    const updateOption = db.prepare(
      "UPDATE answer_options SET text = ?, is_correct = ? WHERE id = ? AND question_id = ?",
    );
    for (const option of edit.options) {
      updateOption.run(option.text, option.isCorrect ? 1 : 0, option.id, questionId);
    }

    db.prepare("UPDATE questions SET prompt = ?, state = ? WHERE id = ?").run(
      edit.prompt,
      QUESTION_STATES.edited,
      questionId,
    );
    db.prepare("UPDATE quizzes SET generation_state = ?, readiness = ? WHERE id = ?").run(
      QUIZ_GENERATION_STATES.edited,
      QUIZ_READINESS.draft,
      question.quizId,
    );

    const savedRow = db
      .prepare(`SELECT ${QUESTION_COLUMNS} FROM questions WHERE id = ?`)
      .get(questionId);
    const saved = mapQuestion(requireRow(savedRow, `Question not found: ${questionId}`));
    return { question: { ...saved, options: listOptions(questionId) }, changed: true };
  });
}

function listOptions(questionId: number): AnswerOption[] {
  return getDb()
    .prepare(
      `SELECT id, question_id, text, media_id, is_correct, position
         FROM answer_options WHERE question_id = ? ORDER BY position`,
    )
    .all(questionId)
    .map(mapOption);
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
