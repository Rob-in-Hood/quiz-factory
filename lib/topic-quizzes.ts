import {
  QUIZ_SET_STATUSES,
  RUN_STATUSES,
  type LlmProvider,
  type QuizGenerationState,
  type QuizReadiness,
  type QuizSetStatus,
  type QuizStrategy,
  type RunStage,
} from "./consts";
import {
  countQuestions,
  listGenerationRuns,
  listQuizzes,
  listQuizSets,
  type Quiz,
} from "./db/repo";

/** One quiz of a set as the topic page lists it. */
export type TopicQuiz = {
  id: number;
  title: string;
  strategy: QuizStrategy;
  difficulty: number;
  provider: LlmProvider;
  generationState: QuizGenerationState;
  readiness: QuizReadiness;
  questionCount: number;
};

/** A run of the topic with the quizzes it saved and, for the newest one, the stage it stopped at. */
export type TopicQuizSet = {
  id: number;
  provider: LlmProvider;
  status: QuizSetStatus;
  createdAt: string;
  quizzes: TopicQuiz[];
  /**
   * The stage that stopped the newest set. A stage row of `generation_runs` names a topic,
   * not a set, so an older failed set keeps `null` instead of borrowing another run's stage.
   */
  failedStage: RunStage | null;
};

/** The sets of a topic, newest first; every set carries the quizzes and question counts it left. */
export function loadTopicQuizzes(topicId: number): TopicQuizSet[] {
  const failedStage = latestFailedStage(topicId);

  return listQuizSets(topicId).map((set, index) => ({
    id: set.id,
    provider: set.provider,
    status: set.status,
    createdAt: set.createdAt,
    failedStage: index === 0 && set.status === QUIZ_SET_STATUSES.failed ? failedStage : null,
    quizzes: listQuizzes(set.id).map(toTopicQuiz),
  }));
}

function toTopicQuiz(quiz: Quiz): TopicQuiz {
  return {
    id: quiz.id,
    title: quiz.title,
    strategy: quiz.strategy,
    difficulty: quiz.difficulty,
    provider: quiz.provider,
    generationState: quiz.generationState,
    readiness: quiz.readiness,
    questionCount: countQuestions(quiz.id),
  };
}

/** Runs come newest first, so the first failed row belongs to the last run of the topic. */
function latestFailedStage(topicId: number): RunStage | null {
  const failed = listGenerationRuns(topicId).find((run) => run.status === RUN_STATUSES.failed);
  return failed?.stage ?? null;
}
