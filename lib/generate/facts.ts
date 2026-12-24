import {
  FACTS,
  FACT_REJECTION_REASONS,
  FACT_SECTIONS,
  FACT_TYPES,
  type FactRejectionReason,
  type FactSection,
  type FactType,
} from "../consts";
import type { FactCandidate } from "../types";

export type FactExtraction =
  | { ok: true; facts: FactCandidate[] }
  | { ok: false; reason: FactRejectionReason };

/** В простом тексте выдержки заголовки вики стоят отдельной строкой: `== Биография ==`, `=== Ранние годы ===`. */
const HEADING_LINE = /^\s*(={1,6})\s*.+?\s*\1\s*$/;

/** Знак конца предложения завершает фразу только перед пробельным символом, поэтому `1.5` и `ru.wikipedia.org` остаются целыми. */
const SENTENCE_END = /([.!?…]+)(?=\s|$)/g;

/** Слова, у которых точка принадлежит слову: `т. е.`, `1963 г.`, `рус.`, `род.`. */
const ABBREVIATIONS = new Set([
  "т", "е", "д", "п", "г", "гг", "в", "вв", "с", "см", "им", "обл", "ул", "кв", "ст",
  "тыс", "млн", "млрд", "руб", "просп", "рус", "англ", "нем", "фр", "лат", "род",
]);

/** Годы — это токен-дата: по нему извлечение определяет тип, а пропуск в вопросе его вырезает. */
export const YEAR = /(?<!\d)(?:1\d{3}|20\d{2})(?!\d)/;

const MONTH_NAMES = [
  "января", "февраля", "марта", "апреля", "мая", "июня",
  "июля", "августа", "сентября", "октября", "ноября", "декабря",
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
].join("|");
const DAY_MONTH = new RegExp(`\\b\\d{1,2}\\s+(?:${MONTH_NAMES})\\b`, "i");
const MONTH_DAY = new RegExp(`\\b(?:${MONTH_NAMES})\\s+\\d{1,2}\\b`, "i");

/** Название или имя в кавычках: «…», „…“, “…”, "…". */
export const QUOTED = /«[^»]+»|„[^“]+“|“[^”]+”|"[^"]+"/;
const CAPITAL = /[А-ЯЁA-Z]/;

/**
 * Читает полный текст статьи в том виде, в каком его присылает вики: лид — это текст до первого
 * заголовка, основная часть идёт после него. Фактом становится предложение длиной 60–220 знаков.
 */
export function extractFacts(articleText: string): FactExtraction {
  if (articleText.trim().length < FACTS.minTextChars) {
    return { ok: false, reason: FACT_REJECTION_REASONS.short_text };
  }

  const facts: FactCandidate[] = [];
  let section: FactSection = FACT_SECTIONS.lead;

  for (const line of articleText.split("\n")) {
    if (HEADING_LINE.test(line)) {
      section = FACT_SECTIONS.body;
      continue;
    }

    for (const sentence of splitSentences(line)) {
      if (sentence.length < FACTS.minSentenceChars || sentence.length > FACTS.maxSentenceChars) {
        continue;
      }

      facts.push({
        text: sentence,
        snippet: sentence,
        section,
        factType: inferFactType(sentence),
        difficultyHint: null,
      });
    }
  }

  if (facts.length === 0) {
    return { ok: false, reason: FACT_REJECTION_REASONS.no_facts };
  }

  return { ok: true, facts };
}

/** В простом тексте выдержки каждый абзац занимает одну строку, поэтому предложения не пересекают перенос строки. */
function splitSentences(line: string): string[] {
  const sentences: string[] = [];
  let start = 0;

  for (const match of line.matchAll(SENTENCE_END)) {
    const terminator = match[1];
    const end = match.index + match[0].length;

    if (terminator === ".") {
      const word = line.slice(0, match.index).match(/[А-ЯЁа-яёA-Za-z]+$/)?.[0];
      // Инициал (`А. С. Пушкин`) и сокращение (`т. е.`, `1963 г.`) сохраняют свою точку.
      if (word && isAbbreviation(word)) continue;
    }

    sentences.push(line.slice(start, end).trim());
    start = end;
  }

  // Хвост без знака конца — остаток заголовка или пункт списка, а не предложение.
  return sentences.filter((sentence) => sentence.length > 0);
}

function isAbbreviation(word: string): boolean {
  if (ABBREVIATIONS.has(word.toLowerCase())) return true;
  return word.length === 1 && CAPITAL.test(word);
}

/** Дата и число — самые конкретные; следом идёт именованная сущность, а простое утверждение — последним. */
function inferFactType(sentence: string): FactType {
  if (YEAR.test(sentence) || DAY_MONTH.test(sentence) || MONTH_DAY.test(sentence)) {
    return FACT_TYPES.date;
  }
  if (/\d/.test(sentence)) return FACT_TYPES.number;
  if (QUOTED.test(sentence) || hasCapitalisedWord(sentence)) return FACT_TYPES.entity;
  return FACT_TYPES.statement;
}

/** Первое слово несёт заглавную букву самого предложения; заглавная дальше называет что-то. */
function hasCapitalisedWord(sentence: string): boolean {
  return sentence
    .split(/\s+/)
    .slice(1)
    .some((word) => CAPITAL.test(word));
}
