import { getDb } from "./client";
import { asNullableNumber, asNumber, asText, requireRow, transaction } from "./sql";

const ATTEMPT_COLUMNS =
  "id, quiz_id, started_at, finished_at, score, total, accuracy, final_difficulty";

/** Один ответ в том виде, в каком его сохраняет запись; правильность берётся из сохранённого варианта. */
export type AttemptAnswerInput = {
  questionId: number;
  optionId: number;
  isCorrect: boolean;
  /** Целевая сложность, на которой задали вопрос. */
  difficultyAt: number;
  msSpent: number;
};

/** Завершённая попытка в том виде, в каком её сохраняет запись. */
export type AttemptInput = {
  quizId: number;
  startedAt: string;
  finishedAt: string;
  score: number;
  total: number;
  accuracy: number;
  finalDifficulty: number;
  answers: readonly AttemptAnswerInput[];
};

/** Сохранённый ответ; ссылки становятся null, если редактор удалит вопрос или его вариант. */
export type AttemptAnswer = {
  id: number;
  attemptId: number;
  questionId: number | null;
  optionId: number | null;
  isCorrect: boolean;
  difficultyAt: number;
  msSpent: number | null;
};

/** Завершённая попытка викторины: набранные игроком баллы и все ответы по порядку. */
export type Attempt = {
  id: number;
  quizId: number;
  startedAt: string;
  finishedAt: string;
  score: number;
  total: number;
  accuracy: number;
  finalDifficulty: number;
  answers: AttemptAnswer[];
};

/** Сохраняет завершённую попытку с её ответами в порядке, в котором их дали. */
export function saveAttempt(input: AttemptInput): Attempt {
  return transaction(() => {
    const db = getDb();
    const row = db
      .prepare(
        `INSERT INTO attempts
           (quiz_id, started_at, finished_at, score, total, accuracy, final_difficulty)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         RETURNING ${ATTEMPT_COLUMNS}`,
      )
      .get(
        input.quizId,
        input.startedAt,
        input.finishedAt,
        input.score,
        input.total,
        input.accuracy,
        input.finalDifficulty,
      );
    const saved = mapAttempt(requireRow(row, `Attempt was not saved for quiz ${input.quizId}`));

    const insertAnswer = db.prepare(
      `INSERT INTO attempt_answers
         (attempt_id, question_id, option_id, is_correct, difficulty_at, ms_spent)
       VALUES (?, ?, ?, ?, ?, ?)
       RETURNING id`,
    );
    const answers = input.answers.map((answer): AttemptAnswer => {
      const answerRow = insertAnswer.get(
        saved.id,
        answer.questionId,
        answer.optionId,
        answer.isCorrect ? 1 : 0,
        answer.difficultyAt,
        answer.msSpent,
      );
      return {
        id: asNumber(
          requireRow(answerRow, `Answer was not saved for question ${answer.questionId}`).id,
        ),
        attemptId: saved.id,
        ...answer,
      };
    });

    return { ...saved, answers };
  });
}

/** Попытки викторины, сначала новые; цикл адаптации читает их точность. */
export function listAttempts(quizId: number): Attempt[] {
  const db = getDb();
  const attempts = db
    .prepare(
      `SELECT ${ATTEMPT_COLUMNS} FROM attempts
        WHERE quiz_id = ?
        ORDER BY started_at DESC, id DESC`,
    )
    .all(quizId);
  const answers = db
    .prepare(
      `SELECT a.id, a.attempt_id, a.question_id, a.option_id, a.is_correct, a.difficulty_at, a.ms_spent
         FROM attempt_answers a
         JOIN attempts t ON t.id = a.attempt_id
        WHERE t.quiz_id = ?
        ORDER BY a.id`,
    )
    .all(quizId);

  const byAttempt = new Map<number, AttemptAnswer[]>();
  for (const row of answers) {
    const answer = mapAnswer(row);
    const list = byAttempt.get(answer.attemptId);
    if (list) list.push(answer);
    else byAttempt.set(answer.attemptId, [answer]);
  }

  return attempts.map((row) => {
    const attempt = mapAttempt(row);
    return { ...attempt, answers: byAttempt.get(attempt.id) ?? [] };
  });
}

/** Средняя точность всех сохранённых попыток: по ней сигнал игрока пересчитывает смещение. */
export type AttemptAccuracy = {
  average: number;
  total: number;
  latestId: number;
};

/** Средняя точность по всем попыткам или `null`, пока ни одной попытки не сохранено. */
export function readAttemptAccuracy(): AttemptAccuracy | null {
  const row = requireRow(
    getDb()
      .prepare("SELECT AVG(accuracy) AS average, COUNT(*) AS total, MAX(id) AS latest_id FROM attempts")
      .get(),
    "Attempt accuracy was not read",
  );
  const total = asNumber(row.total);
  if (total === 0) return null;

  return { average: asNumber(row.average), total, latestId: asNumber(row.latest_id) };
}

/** Хранятся только завершённые попытки, поэтому допускаемые схемой nullable-столбцы всегда заполнены. */
function mapAttempt(row: Record<string, unknown>): Omit<Attempt, "answers"> {
  return {
    id: asNumber(row.id),
    quizId: asNumber(row.quiz_id),
    startedAt: asText(row.started_at),
    finishedAt: asText(row.finished_at),
    score: asNumber(row.score),
    total: asNumber(row.total),
    accuracy: asNumber(row.accuracy),
    finalDifficulty: asNumber(row.final_difficulty),
  };
}

function mapAnswer(row: Record<string, unknown>): AttemptAnswer {
  return {
    id: asNumber(row.id),
    attemptId: asNumber(row.attempt_id),
    questionId: asNullableNumber(row.question_id),
    optionId: asNullableNumber(row.option_id),
    isCorrect: asNumber(row.is_correct) === 1,
    difficultyAt: asNumber(row.difficulty_at),
    msSpent: asNullableNumber(row.ms_spent),
  };
}
