import { describe, expect, it } from "vitest";
import { z } from "zod";
import { FACTS, FACT_REJECTION_REASONS } from "../consts";
import { readFixtureSnapshot } from "../sources/fixtures";
import type { FactCandidate } from "../types";
import { extractFacts } from "./facts";

/** Sentences from the committed snapshot of ru.wikipedia, topic «Супонев, Сергей Евгеньевич». */
const LEAD_DATE =
  "В 1998—2001 годах — руководитель дирекции детских и развлекательных программ на телеканале «ОРТ».";
const LEAD_ENTITY =
  "Создатель российской версии реалити-шоу «Последний герой», автор его русскоязычного названия.";
const BODY_DATE = "Родился 28 января 1963 года в селе Абрамцево Московской области.";
const BODY_DATE_RANGE = "В 1984—1986 годах работал администратором в отделе пропаганды.";
const BODY_ENTITY =
  "Отец — Евгений Козьмич Супонев, актёр и поэт; мать — Галина Владимировна Супонева (в девичестве Куликова), пианистка.";

/** Sentences from other ru.wikipedia topics: «Kraken (даркнет-рынок)» and «IMGSRC.RU». */
const NUMBER = "В базе сервиса более 85 миллионов загруженных пользователями изображений и альбомов.";
const ENTITY_BY_NAME = "Покупатели заходят на Kraken через Tor с луковой маршрутизацией.";
const STATEMENT =
  "Они должны зарегистрироваться и пополнять свой биткойн-баланс, с которого средства списываются продавцам.";

/** Предложение точной длины: повторяющиеся слова и один знак конца. */
function sentenceOf(length: number): string {
  return `${"Слово ".repeat(Math.ceil(length / 6)).slice(0, length - 1)}.`;
}

/** Извлечению нужно 800 знаков, прежде чем оно прочитает предложение; добивка держит тест на его правиле. */
function article(...sentences: string[]): string {
  const lines = [...sentences];
  while (lines.join("\n").trim().length < FACTS.minTextChars) {
    lines.push(sentenceOf(150));
  }
  return lines.join("\n");
}

function extracted(text: string): FactCandidate[] {
  const result = extractFacts(text);
  if (!result.ok) throw new Error(`Expected facts, received ${result.reason}`);
  return result.facts;
}

function typeOf(facts: readonly FactCandidate[], snippet: string): string | undefined {
  return facts.find((fact) => fact.snippet === snippet)?.factType;
}

describe("extractFacts", () => {
  it("rejects an article shorter than the 800-character gate", () => {
    expect(extractFacts("Короткий текст.")).toEqual({
      ok: false,
      reason: FACT_REJECTION_REASONS.short_text,
    });
  });

  it("measures the text without the whitespace around it", () => {
    const short = `${" ".repeat(20)}${sentenceOf(FACTS.minTextChars - 10)}${" ".repeat(20)}`;

    expect(short.length).toBeGreaterThan(FACTS.minTextChars);
    expect(extractFacts(short)).toEqual({
      ok: false,
      reason: FACT_REJECTION_REASONS.short_text,
    });
  });

  it("accepts an article whose trimmed text is exactly at the gate", () => {
    const text = [100, 99, 99, 99, 99, 99, 99, 99].map(sentenceOf).join(" ");

    expect(text).toHaveLength(FACTS.minTextChars);
    expect(extractFacts(text).ok).toBe(true);
  });

  it("keeps sentences of 60 to 220 characters and drops the rest", () => {
    const sentences = extracted(
      article(sentenceOf(59), sentenceOf(60), sentenceOf(220), sentenceOf(221)),
    ).map((fact) => fact.snippet);

    expect(sentences).toContain(sentenceOf(60));
    expect(sentences).toContain(sentenceOf(220));
    expect(sentences).not.toContain(sentenceOf(59));
    expect(sentences).not.toContain(sentenceOf(221));
  });

  it("splits a line into sentences at a terminator followed by a space", () => {
    const sentences = extracted(article(`${BODY_DATE} ${LEAD_DATE}`)).map((fact) => fact.snippet);

    expect(sentences).toContain(BODY_DATE);
    expect(sentences).toContain(LEAD_DATE);
  });

  it("keeps an initial, an abbreviation and a decimal inside one sentence", () => {
    const initial =
      "Инициалы А. С. Пушкина встречаются в статье, и точка после буквы не заканчивает фразу.";
    const abbreviation = "Он работал в театре, т. е. там, где ставят спектакли для взрослых и детей.";
    const year = "В праздничном выпуске передачи от 7 марта 1997 г. был гостем.";
    const fraction =
      "Число 1.5 в тексте не должно рвать предложение на части, даже если дальше идёт слово.";

    const sentences = extracted(article(initial, abbreviation, year, fraction)).map(
      (fact) => fact.snippet,
    );

    expect(sentences).toContain(initial);
    expect(sentences).toContain(abbreviation);
    expect(sentences).toContain(year);
    expect(sentences).toContain(fraction);
  });

  it("reads the lead before the first heading and the body after it", () => {
    const facts = extracted(
      article(
        LEAD_DATE,
        LEAD_ENTITY,
        "== Биография ==",
        BODY_DATE,
        "=== Ранние годы ===",
        BODY_DATE_RANGE,
      ),
    );
    const lead = facts.filter((fact) => fact.section === "lead").map((fact) => fact.snippet);
    const body = facts.filter((fact) => fact.section === "body").map((fact) => fact.snippet);

    expect(lead).toEqual([LEAD_DATE, LEAD_ENTITY]);
    expect(body.slice(0, 2)).toEqual([BODY_DATE, BODY_DATE_RANGE]);
    expect(facts.map((fact) => fact.snippet).some((snippet) => snippet.includes("=="))).toBe(false);
  });

  it("types a fact by its content, the most specific rule first", () => {
    const facts = extracted(
      article(
        BODY_DATE,
        BODY_DATE_RANGE,
        NUMBER,
        LEAD_ENTITY,
        ENTITY_BY_NAME,
        STATEMENT,
        LEAD_DATE,
      ),
    );

    expect(typeOf(facts, BODY_DATE)).toBe("date");
    expect(typeOf(facts, BODY_DATE_RANGE)).toBe("date");
    expect(typeOf(facts, NUMBER)).toBe("number");
    expect(typeOf(facts, LEAD_ENTITY)).toBe("entity");
    expect(typeOf(facts, ENTITY_BY_NAME)).toBe("entity");
    expect(typeOf(facts, STATEMENT)).toBe("statement");
    // Год и название в кавычках вместе дают факт-дату: побеждает более конкретное правило.
    expect(typeOf(facts, LEAD_DATE)).toBe("date");
  });

  it("stores the sentence as the exact quote and leaves the difficulty hint open", () => {
    const text = article(BODY_DATE, LEAD_ENTITY, BODY_ENTITY);
    const facts = extracted(text);

    for (const fact of facts) {
      expect(fact.snippet.length).toBeGreaterThanOrEqual(FACTS.minSentenceChars);
      expect(fact.snippet.length).toBeLessThanOrEqual(FACTS.maxSentenceChars);
      expect(fact.snippet).toBe(fact.snippet.trim());
      expect(text).toContain(fact.snippet);
      expect(fact.text).toBe(fact.snippet);
      expect(fact.difficultyHint).toBeNull();
    }
  });

  it("answers no_facts when the text holds no sentence inside the length window", () => {
    const lines = Array.from({ length: 60 }, () => "Короткая строка").join("\n");
    const long = Array.from({ length: 3 }, () => sentenceOf(FACTS.maxSentenceChars + 50)).join("\n");

    expect(lines.length).toBeGreaterThanOrEqual(FACTS.minTextChars);
    expect(long.length).toBeGreaterThanOrEqual(FACTS.minTextChars);
    expect(extractFacts(lines)).toEqual({ ok: false, reason: FACT_REJECTION_REASONS.no_facts });
    expect(extractFacts(long)).toEqual({ ok: false, reason: FACT_REJECTION_REASONS.no_facts });
  });
});

const EXTRACT_BODY = z.object({
  query: z.object({
    pages: z.array(z.object({ extract: z.string().optional() })),
  }),
});

describe("the full article of the snapshot", () => {
  it("gives lead and body facts whose quotes are exact", () => {
    const snapshot = readFixtureSnapshot("ru.wikipedia");
    const text =
      EXTRACT_BODY.parse(snapshot.extracts["Супонев, Сергей Евгеньевич"]).query.pages[0]?.extract ??
      "";
    const facts = extracted(text);

    expect(facts.length).toBeGreaterThanOrEqual(50);
    expect(facts.some((fact) => fact.section === "lead")).toBe(true);
    expect(facts.some((fact) => fact.section === "body")).toBe(true);
    for (const fact of facts) {
      expect(text).toContain(fact.snippet);
      expect(fact.snippet.includes("==")).toBe(false);
    }
  });
});
