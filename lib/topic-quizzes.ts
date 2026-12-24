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

/** Одна викторина набора в том виде, в каком её показывает страница темы. */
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

/** Запуск темы с сохранёнными им викторинами и, для последнего запуска, этапом, на котором он остановился. */
export type TopicQuizSet = {
  id: number;
  provider: LlmProvider;
  status: QuizSetStatus;
  createdAt: string;
  quizzes: TopicQuiz[];
  /**
   * Этап, остановивший последний набор. Строка этапа в `generation_runs` относится к теме,
   * а не к набору, поэтому старый упавший набор хранит `null`, а не занимает чужой этап.
   */
  failedStage: RunStage | null;
};

/** Наборы темы, сначала новые; каждый набор несёт свои викторины и число вопросов в них. */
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

/** Запуски идут сначала новые, поэтому первая упавшая строка относится к последнему запуску темы. */
function latestFailedStage(topicId: number): RunStage | null {
  const failed = listGenerationRuns(topicId).find((run) => run.status === RUN_STATUSES.failed);
  return failed?.stage ?? null;
}
