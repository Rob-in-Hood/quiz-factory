import type {
  AiFallbackReason,
  FactSection,
  FactType,
  LlmProvider,
  QuestionMechanic,
} from "../../consts";
import type { Fact, TopicMedia } from "../../db/repo";
import type { AiUsage } from "../../types";

export type { AiUsage };

/** Один вариант ответа: редактор правит текст, плеер проверяет `isCorrect`. */
export type QuestionOptionDraft = {
  text: string;
  mediaId: number | null;
  isCorrect: boolean;
};

/** Вопрос в том виде, в каком его оставляет провайдер: факт, на который он ссылается, и показанный файл остаются при нём. */
export type QuestionDraft = {
  mechanic: QuestionMechanic;
  prompt: string;
  /** Точное предложение статьи, которое подтверждает ответ; экраны показывают его как цитату из источника. */
  explanation: string;
  sourceId: number;
  mediaId: number | null;
  difficulty: number;
  /** Кто написал формулировку: `pollinations` или мгновенный запасной `rules`. */
  provider: LlmProvider;
  options: QuestionOptionDraft[];
};

/** Одна викторина и её автор: `fallback` называет, почему за ИИ ответили правила. */
export type QuestionGeneration = {
  provider: LlmProvider;
  questions: QuestionDraft[];
  usage: AiUsage | null;
  fallback: { reason: AiFallbackReason; retryAfterMs: number } | null;
};

/** Что может взять провайдер: название темы, её сохранённые факты и галерею. */
export type GenerationInput = {
  topicTitle: string;
  facts: readonly Fact[];
  media: readonly TopicMedia[];
};

/** Что должен собрать один вызов провайдера: механику, число вопросов и какие факты можно читать. */
export type QuestionRequest = {
  mechanic: QuestionMechanic;
  count: number;
  difficulty: number;
  /** Ограничить фактами из лида или из основной части; без значения — из обеих. */
  section?: FactSection;
  /** Ограничить этими типами фактов; без значения — всеми типами, которые умеет механика. */
  factTypes?: readonly FactType[];
};
