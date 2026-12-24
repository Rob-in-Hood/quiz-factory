/**
 * Завершённое прохождение в том виде, в каком его держит браузер между плеером и экраном
 * результата. Без импортов Node: плеер записывает прохождение, а экран результата его читает.
 */

/** Один ответ в том виде, в каком его записал плеер: заданный вопрос и выбранный вариант. */
export type PlayerAnswerRecord = {
  questionId: number;
  optionId: number;
  /** Целевая сложность, на которой задали вопрос; смешанная викторина платит сверх неё. */
  targetDifficulty: number;
  msSpent: number;
};

/** Завершённое прохождение одной викторины. */
export type PlayerRun = {
  quizId: number;
  answers: PlayerAnswerRecord[];
};

/** Браузер хранит одно прохождение за раз: экран результата спрашивает прохождение своей викторины. */
const RUN_KEY = "quiz-factory:player-run";

/** Только два метода, нужные прохождению, чтобы тест мог передать обычную карту вместо sessionStorage. */
export type RunStore = Pick<Storage, "getItem" | "setItem">;

/** Записывает завершённое прохождение; `false` значит, что браузер отказался его сохранить. */
export function savePlayerRun(run: PlayerRun, store: RunStore | null = browserStore()): boolean {
  if (store === null) return false;

  try {
    store.setItem(RUN_KEY, JSON.stringify(run));
    return true;
  } catch (error) {
    console.error("[player-run] run was not stored", error);
    return false;
  }
}

/** Сохранённое прохождение этой викторины; отсутствующая, битая или чужая запись значит, что результата нет. */
export function readPlayerRun(quizId: number, store: RunStore | null = browserStore()): PlayerRun | null {
  if (store === null) return null;

  try {
    const stored = store.getItem(RUN_KEY);
    if (stored === null) return null;

    const parsed: unknown = JSON.parse(stored);
    return isRun(parsed) && parsed.quizId === quizId ? parsed : null;
  } catch (error) {
    console.error("[player-run] run was not read", error);
    return null;
  }
}

function browserStore(): RunStore | null {
  return typeof sessionStorage === "undefined" ? null : sessionStorage;
}

/** Сохранённая запись приходит из браузера, поэтому её форму проверяют до чтения. */
function isRun(value: unknown): value is PlayerRun {
  if (!isRecord(value)) return false;
  return isId(value.quizId) && Array.isArray(value.answers) && value.answers.every(isAnswer);
}

function isAnswer(value: unknown): value is PlayerAnswerRecord {
  if (!isRecord(value)) return false;
  return (
    isId(value.questionId) &&
    isId(value.optionId) &&
    isNumber(value.targetDifficulty) &&
    isNumber(value.msSpent)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isId(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}
