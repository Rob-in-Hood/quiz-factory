import { CLOZE_KINDS, FACT_TYPES, RULES, type ClozeKind, type FactType } from "../consts";
import { topicWords } from "../sources/media";
import type { FactCandidate } from "../types";
import { QUOTED, YEAR } from "./facts";

/** Что пропуск в вопросе с пропуском оставляет вместо вырезанного токена. */
export const BLANK = "…";

/** Часть цитаты, которая может стать пропуском: её точный текст и место в цитате. */
export type ClozeToken = {
  kind: ClozeKind;
  text: string;
  start: number;
  end: number;
};

type Span = { text: string; start: number; end: number };

/** Число с разрядами или дробной частью: `2 702 951`, `6,707`, `85`. */
const NUMBER = /(?<![\d.,])(?:\d{1,3}(?:[ \u00A0]\d{3})+|\d+(?:[.,]\d+)?)(?![\d])/gu;

/** Имя собственное — слово с заглавной буквы с окончанием, слово через дефис или их ряд. */
const PROPER_NAME =
  /[A-ZА-ЯЁ][a-zа-яё]+(?:-[A-Za-zА-Яа-яЁё]+)?(?:\s+[A-ZА-ЯЁ][a-zа-яё]+(?:-[A-Za-zА-Яа-яЁё]+)?)*/gu;

/** `1998—2001`: последний год диапазона оставляет фразу, которая всё ещё читается как фраза. */
const RANGE_END = /[—–-]\s*((?:1\d{3}|20\d{2}))(?!\d)/u;

const YEAR_ALL = new RegExp(YEAR.source, "gu");
const QUOTED_ALL = new RegExp(QUOTED.source, "gu");

/**
 * Токен, который факт даёт на пропуск: дата — год, число — число, сущность — название
 * в кавычках или имя собственное. У простого утверждения вырезать нечего.
 */
export function findClozeToken(fact: FactCandidate): ClozeToken | null {
  const sentence = fact.text;

  switch (fact.factType) {
    case FACT_TYPES.date: {
      const year = yearToken(sentence);
      return year ? { kind: CLOZE_KINDS.year, ...year } : null;
    }
    case FACT_TYPES.number: {
      const number = firstSpan(sentence, NUMBER);
      return number ? { kind: CLOZE_KINDS.number, ...number } : null;
    }
    case FACT_TYPES.entity: {
      const quoted = firstSpan(sentence, QUOTED_ALL);
      if (quoted) return { kind: CLOZE_KINDS.quoted, ...quoted };

      const name = firstProperName(sentence);
      return name ? { kind: CLOZE_KINDS.name, ...name } : null;
    }
    default:
      return null;
  }
}

/** Ставит `replacement` на место токена; остальная часть цитаты не трогается. */
export function replaceToken(quote: string, token: ClozeToken, replacement: string): string {
  return `${quote.slice(0, token.start)}${replacement}${quote.slice(token.end)}`;
}

/** Заменяет токен пропуском, чтобы вопрос показывал цитату с одной дырой. */
export function blankQuote(quote: string, token: ClozeToken): string {
  return replaceToken(quote, token, BLANK);
}

/** Числа и годы из текста в том виде, как они записаны: `2 702 951`, `1963`, `85`. */
export function findNumbers(text: string): string[] {
  return allSpans(text, NUMBER).map((span) => span.text);
}

/**
 * Неверные варианты берутся из того же материала и того же типа: годы — из фактов-дат, числа — из
 * фактов-чисел, названия в кавычках и имена — из фактов-сущностей. Числа к тому же остаются в одном
 * порядке величины, поэтому к «85» предлагаются «20» или «41», но никогда «3» или год.
 */
export function collectClozeCandidates(
  facts: readonly FactCandidate[],
  kind: ClozeKind,
  exclude: string,
  count: number,
): string[] {
  const sourceType = sourceFactType(kind);
  const target = kind === CLOZE_KINDS.number ? parseNumber(exclude) : null;
  if (kind === CLOZE_KINDS.number && target === null) return [];

  const seen = new Set<string>([exclude]);
  const values: string[] = [];

  for (const fact of facts) {
    if (fact.factType !== sourceType) continue;

    for (const span of tokensOfKind(fact.text, kind)) {
      if (seen.has(span.text)) continue;
      if (target !== null && !sameMagnitude(target, parseNumber(span.text))) continue;

      seen.add(span.text);
      values.push(span.text);
      if (values.length >= count) return values;
    }
  }

  return values;
}

/** Имена из материала, которые могут относиться к другой теме: названия в кавычках и имена собственные. */
export function collectNames(
  facts: readonly FactCandidate[],
  topicTitle: string,
  count: number,
): string[] {
  const stems = topicWords(topicTitle);
  const seen = new Set<string>();
  const names: string[] = [];

  for (const fact of facts) {
    for (const span of allNames(fact.text)) {
      const key = span.text.toLowerCase();
      if (seen.has(key) || sharesTopic(span.text, topicTitle, stems)) continue;

      seen.add(key);
      names.push(span.text);
      if (names.length >= count) return names;
    }
  }

  return names;
}

/** Неверный вариант должен называть другую тему: слова самой темы дали бы второй верный ответ. */
export function namesAnotherTopic(name: string, topicTitle: string): boolean {
  return !sharesTopic(name, topicTitle, topicWords(topicTitle));
}

function sourceFactType(kind: ClozeKind): FactType {
  switch (kind) {
    case CLOZE_KINDS.year:
      return FACT_TYPES.date;
    case CLOZE_KINDS.number:
      return FACT_TYPES.number;
    default:
      return FACT_TYPES.entity;
  }
}

function yearToken(sentence: string): Span | null {
  const range = RANGE_END.exec(sentence);
  if (range) {
    const text = range[1];
    const start = range.index + range[0].length - text.length;
    return { text, start, end: start + text.length };
  }

  return firstSpan(sentence, YEAR_ALL);
}

function tokensOfKind(sentence: string, kind: ClozeKind): Span[] {
  switch (kind) {
    case CLOZE_KINDS.year:
      return allSpans(sentence, YEAR_ALL);
    case CLOZE_KINDS.number:
      return allSpans(sentence, NUMBER);
    case CLOZE_KINDS.quoted:
      return quotedSpans(sentence);
    default: {
      const quoted = quotedSpans(sentence);
      return properNames(sentence).filter((span) => !inside(quoted, span));
    }
  }
}

function firstSpan(sentence: string, pattern: RegExp): Span | null {
  return allSpans(sentence, pattern)[0] ?? null;
}

function allSpans(sentence: string, pattern: RegExp): Span[] {
  const spans: Span[] = [];
  for (const match of sentence.matchAll(pattern)) {
    const start = match.index ?? 0;
    spans.push({ text: match[0], start, end: start + match[0].length });
  }
  return spans;
}

function quotedSpans(sentence: string): Span[] {
  return allSpans(sentence, QUOTED_ALL);
}

/** Первое слово несёт заглавную букву самого предложения, поэтому имена начинаются после него. */
function properNames(sentence: string): Span[] {
  const firstBreak = sentence.search(/\s/);
  const firstWordEnd = firstBreak === -1 ? sentence.length : firstBreak;
  return allSpans(sentence, PROPER_NAME).filter((span) => span.start > firstWordEnd);
}

function firstProperName(sentence: string): Span | null {
  const quoted = quotedSpans(sentence);
  return properNames(sentence).find((span) => !inside(quoted, span)) ?? null;
}

function allNames(sentence: string): Span[] {
  const quoted = quotedSpans(sentence);
  const names = properNames(sentence).filter((span) => !inside(quoted, span));
  return [...quoted, ...names].sort((left, right) => left.start - right.start);
}

function inside(spans: readonly Span[], candidate: Span): boolean {
  return spans.some((span) => candidate.start >= span.start && candidate.end <= span.end);
}

/** `2 702 951` и `6,707` как числа; всё остальное не сравнивается. */
export function parseNumber(text: string): number | null {
  const value = Number(text.replace(/[ \u00A0]/g, "").replace(",", "."));
  return Number.isFinite(value) ? value : null;
}

function sameMagnitude(target: number, candidate: number | null): boolean {
  if (candidate === null || target <= 0 || candidate <= 0) return false;
  return Math.max(target, candidate) / Math.min(target, candidate) <= RULES.magnitudeRatio;
}

/** Имя, у которого есть общее слово с названием темы, дало бы второй верный ответ. */
function sharesTopic(name: string, topicTitle: string, stems: readonly string[]): boolean {
  const title = normalizeWords(topicTitle);
  const words = normalizeWords(name);
  if (words.join(" ") === title.join(" ")) return true;

  return words.some(
    (word) =>
      title.some(
        (topicWord) =>
          topicWord.length >= 4 && (word.startsWith(topicWord) || topicWord.startsWith(word)),
      ) || stems.some((stem) => word.includes(stem)),
  );
}

function normalizeWords(text: string): string[] {
  return text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 0);
}
