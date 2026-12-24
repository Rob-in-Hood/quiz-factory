import { readAdaptationParams } from "./adapt/state";
import {
  getQuiz,
  getQuizSet,
  getTopic,
  listQuestions,
  listTopicMedia,
  listTopicSources,
} from "./db/repo";
import type {
  PlayerMedia,
  PlayerOption,
  PlayerQuestion,
  PlayerQuiz,
  PlayerSource,
} from "./player";

/** Читает викторину с её темой, вопросами, источниками, подписями к файлам и параметрами адаптации. */
export function loadPlayerQuiz(quizId: number): PlayerQuiz | null {
  const quiz = getQuiz(quizId);
  if (!quiz) return null;

  const set = getQuizSet(quiz.setId);
  const topic = set === undefined ? undefined : getTopic(set.topicId);
  if (!topic) return null;

  const sources = new Map(
    listTopicSources(topic.id).map((source): [number, PlayerSource] => [
      source.id,
      { title: source.title, url: source.url },
    ]),
  );
  const media = new Map(
    listTopicMedia(topic.id).map((file): [number, PlayerMedia] => [
      file.id,
      {
        filePageUrl: file.filePageUrl,
        thumbUrl: file.thumbUrl,
        caption: file.caption,
        author: file.author,
        license: file.license,
      },
    ]),
  );

  const questions = listQuestions(quiz.id).map((question): PlayerQuestion => {
    const source = question.sourceId === null ? undefined : sources.get(question.sourceId);
    const file = question.mediaId === null ? undefined : media.get(question.mediaId);

    return {
      id: question.id,
      prompt: question.prompt,
      quote: question.explanation,
      difficulty: question.difficulty,
      source: source ?? null,
      media: file ?? null,
      options: question.options.map((option): PlayerOption => ({
        id: option.id,
        text: option.text,
        isCorrect: option.isCorrect,
      })),
    };
  });

  return {
    quiz: { id: quiz.id, title: quiz.title, difficulty: quiz.difficulty, strategy: quiz.strategy },
    topic: { id: topic.id, title: topic.title },
    adaptation: readAdaptationParams(),
    questions,
  };
}
