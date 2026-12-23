/**
 * A finished player run as the browser keeps it between the player and the result screen.
 * No Node imports: the player writes the run and the result screen reads it.
 */

/** One answer as the player recorded it: the question it asked and the option that was chosen. */
export type PlayerAnswerRecord = {
  questionId: number;
  optionId: number;
  /** The target difficulty the question was asked at; the mixed quiz pays extra above it. */
  targetDifficulty: number;
  msSpent: number;
};

/** A finished run of one quiz. */
export type PlayerRun = {
  quizId: number;
  answers: PlayerAnswerRecord[];
};

/** The browser keeps one run at a time: the result screen asks for the quiz it belongs to. */
const RUN_KEY = "quiz-factory:player-run";

/** Only the two calls the run needs, so a test can pass a plain map instead of sessionStorage. */
export type RunStore = Pick<Storage, "getItem" | "setItem">;

/** Writes the finished run; `false` means the browser refused to store it. */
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

/** The stored run of this quiz; a missing, broken or foreign entry means no result to show. */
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

/** A stored entry comes from the browser, so its shape is checked before anything reads it. */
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
