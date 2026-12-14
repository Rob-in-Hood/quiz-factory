import { describe, expect, it } from "vitest";
import { TOPIC_FIT } from "../consts";
import type { TopicFitInput } from "../types";
import { checkLead, checkTopicFit, isExcludedTitle, partitionTopics } from "./fitness";

const LONG_LEAD = "а".repeat(TOPIC_FIT.minLeadChars + 10);

function candidate(
  title: string,
  options: Partial<Omit<TopicFitInput, "title">> = {},
): TopicFitInput {
  return {
    namespaceId: options.namespaceId ?? 0,
    title,
    lead: options.lead ?? LONG_LEAD,
    hasUsableMedia: options.hasUsableMedia ?? true,
  };
}

/** Titles taken from the ru.wikipedia ranking for 2026-12-08. */
const EXCLUDED_TITLES = [
  "Заглавная_страница",
  "Список_умерших_в_2026_году",
  "8_декабря",
  "1_мая",
];

/** The same ranking ships other language forms, and the filter must not depend on the project. */
const EXCLUDED_TITLES_EN = [
  "Main_Page",
  "List_of_countries_by_population",
  "December_8",
];

/** Real articles, including the ones that carry a colon in the title. */
const ARTICLE_TITLES = [
  "Сталин,_Иосиф_Виссарионович",
  "Кабаева,_Алина_Маратовна",
  "Голодные_игры_(серия_фильмов)",
  "Матч_за_звание_чемпиона_мира_по_шахматам_2026",
  "Сталин_(сериал)",
  "RuTracker.org",
  "Голодные_игры:_Рассвет_жатвы",
  "Дюна:_Часть_третья",
];

/** Pages outside the article namespace, with the `ns` the API returns for them. */
const NAMESPACE_PAGES = [
  { title: "Служебная:Поиск", namespaceId: -1 },
  { title: "Обсуждение участника:Пример", namespaceId: 3 },
  { title: "Википедия:Контакты", namespaceId: 4 },
  { title: "Файл:Home_page_of_the_site_iMGSRC.RU.png", namespaceId: 6 },
  { title: "Категория:Персоналии_по_алфавиту", namespaceId: 14 },
];

describe("isExcludedTitle", () => {
  it.each(EXCLUDED_TITLES)("rejects the ru.wikipedia listing %s", (title) => {
    expect(isExcludedTitle(title)).toBe(true);
  });

  it.each(EXCLUDED_TITLES_EN)("rejects the English listing %s", (title) => {
    expect(isExcludedTitle(title)).toBe(true);
  });

  it.each(ARTICLE_TITLES)("keeps the article %s", (title) => {
    expect(isExcludedTitle(title)).toBe(false);
  });

  it("leaves a namespace title to the namespace check", () => {
    expect(isExcludedTitle("Служебная:Поиск")).toBe(false);
  });

  it("rejects every configured entry, so no entry is dead", () => {
    const dead = [
      ...TOPIC_FIT.excludedStarts.map((start) => `${start}чего-нибудь`),
      ...TOPIC_FIT.excludedTitles,
    ].filter((title) => !isExcludedTitle(title));

    expect(dead).toEqual([]);
  });

  it("keeps every configured entry lowercase: the title is lowercased before the check", () => {
    const mixed = [...TOPIC_FIT.excludedStarts, ...TOPIC_FIT.excludedTitles].filter(
      (entry) => entry !== entry.toLowerCase(),
    );

    expect(mixed).toEqual([]);
  });

  it("does not confuse a disambiguated title with a calendar page", () => {
    expect(isExcludedTitle("8_марта_(фильм)")).toBe(false);
  });

  it("ignores spaces instead of underscores", () => {
    expect(isExcludedTitle("  Заглавная   страница ")).toBe(true);
    expect(isExcludedTitle("Список умерших в 2026 году")).toBe(true);
  });
});

describe("checkLead", () => {
  it("needs no media count, because it spends no request", () => {
    expect(checkLead(candidate("Тема", { hasUsableMedia: false }))).toEqual({ fits: true });
  });

  it("measures the lead without its padding", () => {
    const padded = `${" ".repeat(10)}${"а".repeat(TOPIC_FIT.minLeadChars - 5)}`;

    expect(padded.length).toBeGreaterThan(TOPIC_FIT.minLeadChars);
    expect(checkLead(candidate("Тема", { lead: padded }))).toEqual({
      fits: false,
      reason: "short_lead",
    });
  });
});

describe("checkTopicFit", () => {
  it("accepts an illustrated article with a long lead", () => {
    expect(checkTopicFit(candidate("Сталин,_Иосиф_Виссарионович"))).toEqual({ fits: true });
  });

  it.each(NAMESPACE_PAGES)(
    "rejects $title from namespace $namespaceId",
    ({ title, namespaceId }) => {
      expect(checkTopicFit(candidate(title, { namespaceId }))).toEqual({
        fits: false,
        reason: "service_page",
      });
    },
  );

  it("rejects a listing before the lead", () => {
    expect(checkTopicFit(candidate("Список_фильмов"))).toEqual({
      fits: false,
      reason: "service_page",
    });
  });

  it("accepts a colon in the title of an article", () => {
    expect(checkTopicFit(candidate("Голодные_игры:_Рассвет_жатвы"))).toEqual({ fits: true });
  });

  it("requires a lead of at least 200 characters", () => {
    const shorter = candidate("Тема", { lead: "а".repeat(TOPIC_FIT.minLeadChars - 1) });
    const exact = candidate("Тема", { lead: "а".repeat(TOPIC_FIT.minLeadChars) });

    expect(checkTopicFit(shorter)).toEqual({ fits: false, reason: "short_lead" });
    expect(checkTopicFit(exact)).toEqual({ fits: true });
  });

  it("does not count whitespace as lead text", () => {
    const padded = candidate("Тема", { lead: `${" ".repeat(TOPIC_FIT.minLeadChars)}а` });

    expect(checkTopicFit(padded)).toEqual({ fits: false, reason: "short_lead" });
  });

  it("requires at least one usable file", () => {
    expect(checkTopicFit(candidate("Тема", { hasUsableMedia: false }))).toEqual({
      fits: false,
      reason: "no_media",
    });
    expect(checkTopicFit(candidate("Тема", { hasUsableMedia: true }))).toEqual({ fits: true });
  });

  it("reports the lead before the missing media", () => {
    const thin = candidate("Тема", { lead: "Коротко.", hasUsableMedia: false });

    expect(checkTopicFit(thin)).toEqual({ fits: false, reason: "short_lead" });
  });
});

describe("partitionTopics", () => {
  it("keeps the order and the reason of every drop", () => {
    const candidates = [
      candidate("Первая"),
      candidate("Список_фильмов"),
      candidate("Вторая", { lead: "Коротко." }),
      candidate("Третья"),
      candidate("Служебная:Поиск", { namespaceId: -1 }),
      candidate("Четвёртая", { hasUsableMedia: false }),
    ];

    const { fitted, rejected } = partitionTopics(candidates);

    expect(fitted.map((entry) => entry.title)).toEqual(["Первая", "Третья"]);
    expect(rejected.map(({ title, reason }) => ({ title, reason }))).toEqual([
      { title: "Список_фильмов", reason: "service_page" },
      { title: "Вторая", reason: "short_lead" },
      { title: "Служебная:Поиск", reason: "service_page" },
      { title: "Четвёртая", reason: "no_media" },
    ]);
  });

  it("keeps the extra fields a caller brings, such as views and rank", () => {
    const ranked = [
      { ...candidate("Первая"), views: 9000, rank: 3 },
      { ...candidate("Список_фильмов"), views: 4000, rank: 17 },
    ];

    const { fitted, rejected } = partitionTopics(ranked);

    expect(fitted).toEqual([
      {
        namespaceId: 0,
        title: "Первая",
        lead: LONG_LEAD,
        hasUsableMedia: true,
        views: 9000,
        rank: 3,
      },
    ]);
    expect(rejected).toEqual([
      {
        namespaceId: 0,
        title: "Список_фильмов",
        lead: LONG_LEAD,
        hasUsableMedia: true,
        views: 4000,
        rank: 17,
        reason: "service_page",
      },
    ]);
  });

  it("returns empty lists for an empty ranking", () => {
    expect(partitionTopics([])).toEqual({ fitted: [], rejected: [] });
  });
});
