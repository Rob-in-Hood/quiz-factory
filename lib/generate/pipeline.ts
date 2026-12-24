import {
  DEFAULT_LLM_PROVIDER,
  FACT_REJECTION_REASONS,
  GENERATION_ERROR_REASONS,
  LLM_PROVIDERS,
  QUIZ_SET_STATUSES,
  RUN_STAGES,
  RUN_STATUSES,
  TOPIC_SOURCE_KINDS,
  type FactRejectionReason,
  type GenerationErrorReason,
  type LlmProvider,
} from "../consts";
import {
  createQuizSet,
  getTopic,
  saveFacts,
  saveQuiz,
  setQuizSetStatus,
  type Fact,
  type Quiz,
  type QuizSet,
  type Topic,
  type TopicMedia,
  type TopicSource,
} from "../db/repo";
import { fetchTopicExtract } from "../sources/wikimedia";
import { loadTopicPage } from "../topic";
import { GenerationError } from "./error";
import { extractFacts } from "./facts";
import type { GenerationInput, QuestionDraft } from "./providers/types";
import { generateQuiz, toQuizInput } from "./quizzes";
import { recordQuizRun, runStage } from "./run";
import { QUIZ_TEMPLATES } from "./templates";

export type GenerationOptions = {
  /** Переопределяет `LLM_PROVIDER`, чтобы тесты и переключение провайдера могли назвать провайдера. */
  provider?: LlmProvider;
};

/** Что оставляет завершённый запуск: строку набора и пять сохранённых викторин. */
export type GeneratedSet = {
  set: QuizSet;
  quizzes: Quiz[];
};

/** `LLM_PROVIDER` называет провайдера; значение вне списка — ошибка настройки. */
export function resolveProvider(name: string | undefined = process.env.LLM_PROVIDER): LlmProvider {
  const value = name ?? DEFAULT_LLM_PROVIDER;
  if (value !== LLM_PROVIDERS.pollinations && value !== LLM_PROVIDERS.rules) {
    throw new GenerationError(GENERATION_ERROR_REASONS.provider, { stage: null });
  }
  return value;
}

/**
 * Собирает пять викторин темы за один запуск: источники, факты, вопросы, медиа.
 * Каждый этап пишет свою строку в `generation_runs`. Сбой помечает набор как failed и сохраняет
 * то, что успело завершиться, чтобы экран мог назвать остановившийся этап.
 */
export async function generateQuizSet(
  topicId: number,
  options: GenerationOptions = {},
): Promise<GeneratedSet> {
  const provider = options.provider ?? resolveProvider();
  const topic = getTopic(topicId);
  if (!topic) {
    throw new GenerationError(GENERATION_ERROR_REASONS.topicMissing, { stage: null });
  }

  const set = createQuizSet(topicId, provider, new Date().toISOString());
  try {
    const materials = await runStage(topicId, RUN_STAGES.sources, () => loadMaterials(topic));
    const facts = await runStage(topicId, RUN_STAGES.facts, () =>
      loadFacts(topic, materials.article),
    );
    const input: GenerationInput = { topicTitle: topic.title, facts, media: materials.media };
    const generated = await generateQuizzes(topicId, set.id, input, provider);
    await runStage(topicId, RUN_STAGES.media, async () => {
      verifyMedia(materials.media, generated);
    });

    setQuizSetStatus(set.id, QUIZ_SET_STATUSES.ready);
    return {
      set: { ...set, status: QUIZ_SET_STATUSES.ready },
      quizzes: generated.map((entry) => entry.quiz),
    };
  } catch (error) {
    setQuizSetStatus(set.id, QUIZ_SET_STATUSES.failed);
    throw error;
  }
}

type Materials = { article: TopicSource; media: TopicMedia[] };

/** Сохранённые материалы темы; страница темы обновляет их, когда они старше суток. */
async function loadMaterials(topic: Topic): Promise<Materials> {
  const view = await loadTopicPage(topic.id);
  if (view === null) {
    throw new GenerationError(GENERATION_ERROR_REASONS.topicMissing, { stage: RUN_STAGES.sources });
  }

  const article = view.sources.find((source) => source.kind === TOPIC_SOURCE_KINDS.article);
  if (!article) {
    throw new GenerationError(GENERATION_ERROR_REASONS.noArticle, { stage: RUN_STAGES.sources });
  }

  return { article, media: view.media };
}

/** Факты читаются заново при каждом запуске, поэтому вопрос всегда берётся из текста, который вики хранит сейчас. */
async function loadFacts(topic: Topic, article: TopicSource): Promise<Fact[]> {
  const extract = await fetchTopicExtract({
    title: article.title,
    project: topic.project,
    full: true,
  });
  const extraction = extractFacts(extract.extract);
  if (!extraction.ok) {
    throw new GenerationError(factFailure(extraction.reason), {
      stage: RUN_STAGES.facts,
      subject: topic.title,
    });
  }

  return saveFacts(topic.id, article.id, extraction.facts);
}

function factFailure(reason: FactRejectionReason): GenerationErrorReason {
  switch (reason) {
    case FACT_REJECTION_REASONS.short_text:
      return GENERATION_ERROR_REASONS.shortText;
    case FACT_REJECTION_REASONS.no_facts:
      return GENERATION_ERROR_REASONS.noFacts;
  }
}

/** Сохранённая викторина с черновиками, из которых её сохранили: этап медиа проверяет показанные файлы. */
type GeneratedQuiz = { quiz: Quiz; questions: readonly QuestionDraft[] };

/** Одна строка запуска на викторину: провайдер, токены и затраченное время, чтобы викторина объяснялась сама. */
async function generateQuizzes(
  topicId: number,
  setId: number,
  input: GenerationInput,
  provider: LlmProvider,
): Promise<GeneratedQuiz[]> {
  const generated: GeneratedQuiz[] = [];

  for (const template of QUIZ_TEMPLATES) {
    const startedAt = new Date().toISOString();
    const generation = await generateQuiz(input, template, provider);
    const finishedAt = new Date().toISOString();

    if (generation.questions.length === 0) {
      recordQuizRun({
        topicId,
        quizId: null,
        status: RUN_STATUSES.failed,
        provider: generation.provider,
        error: `${GENERATION_ERROR_REASONS.noQuestions}: ${template.strategy}`,
        usage: generation.usage,
        startedAt,
        finishedAt,
      });
      throw new GenerationError(GENERATION_ERROR_REASONS.noQuestions, {
        stage: RUN_STAGES.questions,
        subject: template.title,
      });
    }

    const quiz = saveQuiz(setId, toQuizInput(template, generation));
    recordQuizRun({
      topicId,
      quizId: quiz.id,
      status: RUN_STATUSES.ok,
      provider: quiz.provider,
      error: null,
      usage: generation.usage,
      startedAt,
      finishedAt,
    });
    generated.push({ quiz, questions: generation.questions });
  }

  return generated;
}

/** Каждый вопрос с файлом указывает на файл галереи этой темы, у которого есть лицензия. */
function verifyMedia(gallery: readonly TopicMedia[], quizzes: readonly GeneratedQuiz[]): void {
  const media = new Map(gallery.map((file) => [file.id, file]));

  for (const entry of quizzes) {
    for (const question of entry.questions) {
      if (question.mediaId === null) continue;

      const file = media.get(question.mediaId);
      if (!file || file.license === null) {
        throw new GenerationError(GENERATION_ERROR_REASONS.mediaMissing, {
          stage: RUN_STAGES.media,
          subject: entry.quiz.title,
        });
      }
    }
  }
}

