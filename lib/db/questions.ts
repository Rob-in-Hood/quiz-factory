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

/** Вопрос в том виде, в каком его оставляет генератор: цитата и источник остаются при нём. */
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

/** Сохранённый вопрос с вариантами: редактор читает и меняет одну и ту же форму. */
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

/** Один вариант ответа в том виде, в каком его сохраняет редактор: текст и признак верного ответа. */
export type AnswerOptionEdit = {
  id: number;
  text: string;
  isCorrect: boolean;
};

/** Что редактор может менять: формулировку вопроса и его ответы, но никогда — цитату из источника. */
export type QuestionEdit = {
  prompt: string;
  options: readonly AnswerOptionEdit[];
};

/** Сохранённый вопрос и признак того, изменилось ли что-нибудь, чтобы пустая правка не трогала `state`. */
export type QuestionEditResult = {
  question: Question;
  changed: boolean;
};

/** Вопросы с вариантами в порядке, в котором их задают. */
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

/** Сколько вопросов в викторине: список на странице темы показывает число, а редактор его проверяет. */
export function countQuestions(quizId: number): number {
  const row = getDb()
    .prepare("SELECT COUNT(*) AS total FROM questions WHERE quiz_id = ?")
    .get(quizId);
  return asNumber(requireRow(row, `Question count was not read for quiz ${quizId}`).total);
}

/**
 * Сохраняет правку одного вопроса из редактора. Настоящее изменение помечает вопрос и его
 * викторину как edited и возвращает викторину в draft: проверенная викторина изменилась,
 * значит, ей нужна новая проверка готовности.
 */
export function updateQuestion(questionId: number, edit: QuestionEdit): QuestionEditResult {
  return transaction(() => {
    const db = getDb();
    const storedRow = db
      .prepare(`SELECT ${QUESTION_COLUMNS} FROM questions WHERE id = ?`)
      .get(questionId);
    const question = mapQuestion(requireRow(storedRow, `Question not found: ${questionId}`));
    const storedOptions = listOptions(questionId);

    // Редактор присылает весь список: вариант чужого вопроса записывать нельзя.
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
