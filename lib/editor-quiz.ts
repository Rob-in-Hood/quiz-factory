import {
  getQuiz,
  getQuizSet,
  getTopic,
  listQuestions,
  listTopicMedia,
  listTopicSources,
} from "./db/repo";
import {
  validateQuiz,
  type EditorMedia,
  type EditorOption,
  type EditorQuestion,
  type EditorQuiz,
  type EditorSource,
} from "./editor";

/** Читает викторину с её темой, источниками и галереей, чтобы редактор показывал всё, что нужно проверкам. */
export function loadEditorQuiz(quizId: number): EditorQuiz | null {
  const quiz = getQuiz(quizId);
  if (!quiz) return null;

  const set = getQuizSet(quiz.setId);
  const topic = set === undefined ? undefined : getTopic(set.topicId);
  if (!topic) return null;

  const sources = new Map(
    listTopicSources(topic.id).map((source): [number, EditorSource] => [
      source.id,
      { id: source.id, title: source.title, url: source.url },
    ]),
  );
  const media = new Map(
    listTopicMedia(topic.id).map((file): [number, EditorMedia] => [
      file.id,
      { id: file.id, filePageUrl: file.filePageUrl, thumbUrl: file.thumbUrl },
    ]),
  );

  const questions = listQuestions(quiz.id).map((question): EditorQuestion => {
    const source = question.sourceId === null ? undefined : sources.get(question.sourceId);
    const file = question.mediaId === null ? undefined : media.get(question.mediaId);

    return {
      id: question.id,
      sourceId: question.sourceId,
      position: question.position,
      mechanic: question.mechanic,
      prompt: question.prompt,
      quote: question.explanation,
      source: source ?? null,
      media: file ?? null,
      difficulty: question.difficulty,
      origin: question.origin,
      state: question.state,
      options: question.options.map((option): EditorOption => ({
        id: option.id,
        text: option.text,
        isCorrect: option.isCorrect,
      })),
    };
  });

  return {
    quiz: {
      id: quiz.id,
      title: quiz.title,
      strategy: quiz.strategy,
      difficulty: quiz.difficulty,
      provider: quiz.provider,
      generationState: quiz.generationState,
      readiness: quiz.readiness,
    },
    topic: { id: topic.id, title: topic.title },
    questions,
    issues: validateQuiz(questions),
  };
}
