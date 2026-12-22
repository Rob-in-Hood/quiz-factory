import {
  QUESTION_ORIGINS,
  QUESTION_STATES,
  QUIZ_GENERATION_STATES,
  QUIZ_READINESS,
  QUIZ_STRATEGIES,
  type LlmProvider,
  type QuestionMechanic,
  type QuizGenerationState,
  type QuizReadiness,
  type QuizStrategy,
} from "../consts";
import { getDb } from "./client";
import type { QuestionInput } from "./questions";
import { asNumber, asProvider, asQuestionMechanic, asText, requireRow, transaction } from "./sql";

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

export type QuizInput = {
  title: string;
  strategy: QuizStrategy;
  mechanicMix: MechanicMix;
  difficulty: number;
  provider: LlmProvider;
  questions: readonly QuestionInput[];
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

export function getQuiz(id: number): Quiz | undefined {
  const row = getDb().prepare(`SELECT ${QUIZ_COLUMNS} FROM quizzes WHERE id = ?`).get(id);
  return row ? mapQuiz(row) : undefined;
}

/** Writes the readiness flag; the action validates the checks before it marks a quiz ready. */
export function setQuizReadiness(quizId: number, readiness: QuizReadiness): Quiz {
  const row = getDb()
    .prepare(`UPDATE quizzes SET readiness = ? WHERE id = ? RETURNING ${QUIZ_COLUMNS}`)
    .get(readiness, quizId);
  return mapQuiz(requireRow(row, `Quiz not found: ${quizId}`));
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


