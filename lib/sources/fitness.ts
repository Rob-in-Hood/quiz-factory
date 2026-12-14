import { TOPIC_FIT, TOPIC_FIT_REASONS, type TopicFitReason } from "../consts";
import type { TopicFitCheck, TopicFitInput } from "../types";

/** A rejected candidate carries the reason next to the candidate itself. */
export type TopicFitRejection<T> = T & { reason: TopicFitReason };

/** What a lead can fail on: the rules that need neither a media request nor a trend call. */
export type TopicLeadCheck =
  | { fits: true }
  | { fits: false; reason: Exclude<TopicFitReason, typeof TOPIC_FIT_REASONS.no_media> };

/** The lead rules read no media, so that flag is not part of this check. */
export type TopicLeadInput = Omit<TopicFitInput, "hasUsableMedia">;

/** `8 декабря` and `december 8`: a day of the year, not a subject. */
const CALENDAR_PAGE =
  /^(?:\d{1,2} (?:января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)|(?:january|february|march|april|may|june|july|august|september|october|november|december) \d{1,2})$/;

/** A landing page, a list or a calendar page is not a topic. Free: no request needed. */
export function isExcludedTitle(title: string): boolean {
  const name = normalizeTitle(title);

  return (
    TOPIC_FIT.excludedTitles.includes(name) ||
    TOPIC_FIT.excludedStarts.some((start) => name.startsWith(start)) ||
    CALENDAR_PAGE.test(name)
  );
}

/** Namespace, then the title, then the lead: one place, so a caller cannot drift from it. */
export function checkLead(input: TopicLeadInput): TopicLeadCheck {
  if (input.namespaceId !== 0 || isExcludedTitle(input.title)) {
    return { fits: false, reason: TOPIC_FIT_REASONS.service_page };
  }

  if (input.lead.trim().length < TOPIC_FIT.minLeadChars) {
    return { fits: false, reason: TOPIC_FIT_REASONS.short_lead };
  }

  return { fits: true };
}

/** Namespace first, then the lead, then the files. Fact extraction applies its own text rule. */
export function checkTopicFit(input: TopicFitInput): TopicFitCheck {
  const lead = checkLead(input);
  if (!lead.fits) return lead;

  if (!input.hasUsableMedia) return { fits: false, reason: TOPIC_FIT_REASONS.no_media };

  return { fits: true };
}

/** Keeps the input order and says why each dropped candidate was dropped. */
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

/** `Сталин,_Иосиф_Виссарионович` and `Main_Page` — one comparable form. */
function normalizeTitle(title: string): string {
  return title.replaceAll("_", " ").replace(/\s+/g, " ").trim().toLowerCase();
}
