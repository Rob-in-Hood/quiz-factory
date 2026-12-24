import { describe, expect, it } from "vitest";
import { CLOZE_KINDS } from "../consts";
import type { FactCandidate } from "../types";
import {
  BLANK,
  blankQuote,
  collectClozeCandidates,
  collectNames,
  findClozeToken,
  replaceToken,
} from "./distractors";

/** Настоящие предложения из закоммиченного снимка ru.wikipedia. */
const YEAR_RANGE =
  "В 1998—2001 годах — руководитель дирекции детских и развлекательных программ на телеканале «ОРТ».";
const BODY_DATE = "Родился 28 января 1963 года в селе Абрамцево Московской области.";
const YEAR_SINGLE = "В 1984—1986 годах работал администратором в отделе пропаганды.";
const QUOTED_TITLE =
  "Создатель российской версии реалити-шоу «Последний герой», автор его русскоязычного названия.";
const OTHER_QUOTED =
  "Основатель, лидер и единственный бессменный участник рок-группы «Машина времени».";
const NAME_FACT = "Покупатели заходят на Kraken через Tor с луковой маршрутизацией.";
const NUMBER_FACT =
  "В базе сервиса более 85 миллионов загруженных пользователями изображений и альбомов.";
const GROUPED_NUMBER =
  "На трекере зарегистрировано 2 702 951 раздач (из которых 2 645 998 «живых»), суммарный размер раздач трекера составляет более 6,707 ПБ.";
const MATCH_AGE =
  "Матч стал самым «молодым» чемпионским матчем в истории шахмат: на момент его начала обоим шахматистам было по 20 лет.";
const SMALL_NUMBER = "Занимает 3 строчку официального рейтинга Meta UFC в полулёгком весе.";
const FOUR = "Занимает 4 строчку официального рейтинга ESPN UFC в полутяжёлом весе.";
const STATEMENT =
  "Они должны зарегистрироваться и пополнять свой биткойн-баланс, с которого средства списываются продавцам.";
const FATHER =
  "Отец — Евгений Козьмич Супонев, актёр и поэт; мать — Галина Владимировна Супонева (в девичестве Куликова), пианистка.";
const FESTIVE =
  "Все праздничные программы, посвящённые государственным праздникам в 1984 году, были созданы при непосредственном участии Сергея Супонева.";

function fact(text: string, factType: FactCandidate["factType"]): FactCandidate {
  return { text, snippet: text, section: "body", factType, difficultyHint: null };
}

function tokenOf(text: string, factType: FactCandidate["factType"]) {
  const token = findClozeToken(fact(text, factType));
  if (!token) throw new Error(`Expected a token in: ${text}`);
  return token;
}

describe("findClozeToken", () => {
  it("cuts the trailing year of a range out of a date fact", () => {
    const token = tokenOf(YEAR_RANGE, "date");

    expect(token).toMatchObject({ kind: CLOZE_KINDS.year, text: "2001" });
    expect(YEAR_RANGE.slice(token.start, token.end)).toBe("2001");
  });

  it("cuts a single year out of a date fact", () => {
    expect(tokenOf(BODY_DATE, "date")).toMatchObject({ kind: CLOZE_KINDS.year, text: "1963" });
  });

  it("cuts a count out of a number fact, grouping is kept", () => {
    expect(tokenOf(NUMBER_FACT, "number")).toMatchObject({
      kind: CLOZE_KINDS.number,
      text: "85",
    });
    expect(tokenOf(GROUPED_NUMBER, "number")).toMatchObject({
      kind: CLOZE_KINDS.number,
      text: "2 702 951",
    });
  });

  it("prefers a quoted title and falls back to a proper name", () => {
    expect(tokenOf(QUOTED_TITLE, "entity")).toMatchObject({
      kind: CLOZE_KINDS.quoted,
      text: "«Последний герой»",
    });
    expect(tokenOf(NAME_FACT, "entity")).toMatchObject({
      kind: CLOZE_KINDS.name,
      text: "Kraken",
    });
  });

  it("leaves a plain statement without a token", () => {
    expect(findClozeToken(fact(STATEMENT, "statement"))).toBeNull();
  });
});

describe("blankQuote and replaceToken", () => {
  it("turns the token into a blank and keeps the rest of the quote", () => {
    const token = tokenOf(YEAR_RANGE, "date");

    expect(blankQuote(YEAR_RANGE, token)).toBe(
      "В 1998—… годах — руководитель дирекции детских и развлекательных программ на телеканале «ОРТ».",
    );
    expect(BLANK).toBe("…");
  });

  it("puts a replacement in the token's place", () => {
    const token = tokenOf(YEAR_RANGE, "date");

    expect(replaceToken(YEAR_RANGE, token, "1984")).toBe(YEAR_RANGE.replace("2001", "1984"));
  });
});

describe("collectClozeCandidates", () => {
  it("takes years from date facts and skips the target and counts", () => {
    const material = [
      fact(YEAR_RANGE, "date"),
      fact(BODY_DATE, "date"),
      fact(YEAR_SINGLE, "date"),
      fact(NUMBER_FACT, "number"),
    ];

    expect(collectClozeCandidates(material, CLOZE_KINDS.year, "2001", 3)).toEqual([
      "1998",
      "1963",
      "1984",
    ]);
  });

  it("keeps counts of one magnitude only", () => {
    const material = [
      fact(NUMBER_FACT, "number"),
      fact(MATCH_AGE, "number"),
      fact(SMALL_NUMBER, "number"),
      fact(FOUR, "number"),
      fact(YEAR_RANGE, "date"),
    ];

    expect(collectClozeCandidates(material, CLOZE_KINDS.number, "85", 3)).toEqual(["20"]);
    expect(collectClozeCandidates(material, CLOZE_KINDS.number, "4", 3)).toEqual(["20", "3"]);
  });

  it("gives a grouped count only counts of the same magnitude", () => {
    const material = [fact(GROUPED_NUMBER, "number"), fact(NUMBER_FACT, "number")];

    expect(collectClozeCandidates(material, CLOZE_KINDS.number, "2 702 951", 3)).toEqual([
      "2 645 998",
    ]);
  });

  it("takes quoted titles only from entity facts", () => {
    const material = [
      fact(QUOTED_TITLE, "entity"),
      fact(OTHER_QUOTED, "entity"),
      fact(YEAR_RANGE, "date"),
    ];

    expect(collectClozeCandidates(material, CLOZE_KINDS.quoted, "«Последний герой»", 3)).toEqual([
      "«Машина времени»",
    ]);
  });

  it("takes proper names from entity facts, never quoted titles", () => {
    const material = [
      fact(NAME_FACT, "entity"),
      fact(FATHER, "entity"),
      fact(QUOTED_TITLE, "entity"),
    ];

    expect(collectClozeCandidates(material, CLOZE_KINDS.name, "Kraken", 3)).toEqual([
      "Tor",
      "Евгений Козьмич Супонев",
      "Галина Владимировна Супонева",
    ]);
  });

  it("returns at most the asked number of candidates, without repeats", () => {
    const material = [
      fact(YEAR_RANGE, "date"),
      fact(BODY_DATE, "date"),
      fact(YEAR_SINGLE, "date"),
      fact(YEAR_SINGLE, "date"),
    ];

    expect(collectClozeCandidates(material, CLOZE_KINDS.year, "2001", 2)).toEqual(["1998", "1963"]);
  });
});

describe("collectNames", () => {
  it("offers quoted titles and names that do not share topic words", () => {
    const material = [
      fact(QUOTED_TITLE, "entity"),
      fact(NAME_FACT, "entity"),
      fact(FATHER, "entity"),
      fact(FESTIVE, "date"),
    ];

    expect(collectNames(material, "Супонев, Сергей Евгеньевич", 6)).toEqual([
      "«Последний герой»",
      "Kraken",
      "Tor",
      "Куликова",
    ]);
  });

  it("stops at the asked count", () => {
    const material = [fact(QUOTED_TITLE, "entity"), fact(NAME_FACT, "entity")];

    expect(collectNames(material, "Супонев, Сергей Евгеньевич", 1)).toEqual(["«Последний герой»"]);
  });

  it("never offers the topic title itself", () => {
    const material = [fact("Группа «Супонев» выступила на фестивале в честь дня города.", "entity")];

    expect(collectNames(material, "Супонев", 3)).toEqual([]);
  });
});
