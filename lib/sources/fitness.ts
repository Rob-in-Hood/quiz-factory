import { TOPIC_FIT, TOPIC_FIT_REASONS, type TopicFitReason } from "../consts";
import type { TopicFitCheck, TopicFitInput } from "../types";

/** Отклонённый кандидат несёт причину рядом с самим кандидатом. */
export type TopicFitRejection<T> = T & { reason: TopicFitReason };

/** На чём может провалиться лид: правила, которым не нужны ни запрос медиа, ни вызов тренда. */
export type TopicLeadCheck =
  | { fits: true }
  | { fits: false; reason: Exclude<TopicFitReason, typeof TOPIC_FIT_REASONS.no_media> };

/** Правила лида не читают медиа, поэтому этого флага в проверке нет. */
export type TopicLeadInput = Omit<TopicFitInput, "hasUsableMedia">;

/** `8 декабря` и `december 8`: день года, а не предмет статьи. */
const CALENDAR_PAGE =
  /^(?:\d{1,2} (?:января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)|(?:january|february|march|april|may|june|july|august|september|october|november|december) \d{1,2})$/;

/** Заглавная страница, список или страница календаря — не тема. Бесплатно: запрос не нужен. */
export function isExcludedTitle(title: string): boolean {
  const name = normalizeTitle(title);

  return (
    TOPIC_FIT.excludedTitles.includes(name) ||
    TOPIC_FIT.excludedStarts.some((start) => name.startsWith(start)) ||
    CALENDAR_PAGE.test(name)
  );
}

/** Пространство имён, затем название, затем лид: одно место, от которого вызывающий не разойдётся. */
export function checkLead(input: TopicLeadInput): TopicLeadCheck {
  if (input.namespaceId !== 0 || isExcludedTitle(input.title)) {
    return { fits: false, reason: TOPIC_FIT_REASONS.service_page };
  }

  if (input.lead.trim().length < TOPIC_FIT.minLeadChars) {
    return { fits: false, reason: TOPIC_FIT_REASONS.short_lead };
  }

  return { fits: true };
}

/** Сначала пространство имён, затем лид, затем файлы. Извлечение фактов применяет своё правило о тексте. */
export function checkTopicFit(input: TopicFitInput): TopicFitCheck {
  const lead = checkLead(input);
  if (!lead.fits) return lead;

  if (!input.hasUsableMedia) return { fits: false, reason: TOPIC_FIT_REASONS.no_media };

  return { fits: true };
}

/** Сохраняет входной порядок и говорит, почему отброшен каждый кандидат. */
export function partitionTopics<T extends TopicFitInput>(
  candidates: readonly T[],
): { fitted: T[]; rejected: TopicFitRejection<T>[] } {
  const fitted: T[] = [];
  const rejected: TopicFitRejection<T>[] = [];

  for (const candidate of candidates) {
    const check = checkTopicFit(candidate);

    if (check.fits) fitted.push(candidate);
    else rejected.push({ ...candidate, reason: check.reason });
  }

  return { fitted, rejected };
}

/** `Сталин,_Иосиф_Виссарионович` и `Main_Page` — одна сравнимая форма. */
function normalizeTitle(title: string): string {
  return title.replaceAll("_", " ").replace(/\s+/g, " ").trim().toLowerCase();
}
