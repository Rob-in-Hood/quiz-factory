/** Доменные типы, общие для слоя источников, репозитория и экранов. */
import type { ErrorKind, FactSection, FactType, RunStage, TopicFitReason } from "./consts";

export type TopArticle = {
  title: string;
  views: number;
  rank: number;
};

export type PageviewsTop = {
  date: string;
  project: string;
  articles: TopArticle[];
};

export type DailyViews = {
  date: string;
  views: number;
};

export type TopicTrend = {
  views7d: number;
  /** Доля, а не процент: `0.34` — это `+34%`. Ноль, когда базы для сравнения нет. */
  trendPct: number;
  hasBaseline: boolean;
  recentMean: number;
  previousWeekMean: number;
  daily: DailyViews[];
};

export type TopicExtract = {
  title: string;
  /** `ns` страницы: `0` — статья, `-1` — служебная. */
  namespaceId: number;
  description: string | null;
  extract: string;
  url: string;
  leadImageUrl: string | null;
  leadImageName: string | null;
};

export type TopicMediaItem = {
  fileTitle: string;
  filePageUrl: string;
  thumbUrl: string;
  mime: string;
  width: number;
  license: string | null;
  licenseUrl: string | null;
  author: string | null;
  caption: string | null;
  isLead: boolean;
};

export type TopicFitCheck = { fits: true } | { fits: false; reason: TopicFitReason };

/** Что проверяет лента: пространство имён страницы, название из рейтинга, лид и наличие пригодного файла. */
export type TopicFitInput = {
  /** `ns` из ответа с выдержкой: всё, кроме `0`, — не статья, включая псевдонимы. */
  namespaceId: number;
  title: string;
  /** Выдержка лида (`exintro=1`); для фактов статье всё равно нужен достаточно длинный полный текст. */
  lead: string;
  /** Файл, прошедший `isUsableMedia`: лента узнаёт только о его наличии, галерея живёт на странице темы. */
  hasUsableMedia: boolean;
};

/** Факт в том виде, в каком его оставляет извлечение: формулировка факта и точная цитата, которая его подтверждает. */
export type FactCandidate = {
  /** Формулировка, из которой строится вопрос; извлечение кладёт сюда предложение статьи. */
  text: string;
  /** Предложение в точности в том виде, в каком оно есть в статье. */
  snippet: string;
  section: FactSection;
  factType: FactType;
  /** Предлагаемая сложность 1..3; извлечение оставляет её пустой. */
  difficultyHint: number | null;
};

/** Число токенов, которое провайдер ИИ сообщил для одного ответа; хранится вместе с запуском генерации. */
export type AiUsage = {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
};

/** Готовая к показу ошибка: без стеков, кодов ответа и сырого текста провайдера. */
export type AppError = {
  kind: ErrorKind;
  title: string;
  message: string;
  retryable: boolean;
  stage?: RunStage;
};

/** Серверные действия не бросают исключение в клиент: они возвращают либо данные, либо показываемую ошибку. */
export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: AppError };
