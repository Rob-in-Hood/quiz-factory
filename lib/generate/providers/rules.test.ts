import { describe, expect, it } from "vitest";
import { z } from "zod";
import { LLM_PROVIDERS, QUESTION_MECHANICS, RULES, type QuestionMechanic } from "../../consts";
import type { Fact, TopicMedia } from "../../db/repo";
import { readFixtureSnapshot } from "../../sources/fixtures";
import { extractFacts } from "../facts";
import { generateWithRules } from "./rules";
import type { GenerationInput, QuestionDraft, QuestionRequest } from "./types";

const EXTRACT_BODY = z.object({
  query: z.object({ pages: z.array(z.object({ extract: z.string().optional() })) }),
});

/** The topic and the sentences of the committed ru.wikipedia snapshot. */
const TOPIC_TITLE = "Супонев, Сергей Евгеньевич";
const SOURCE_ID = 10;

const LEAD_DATE =
  "В 1998—2001 годах — руководитель дирекции детских и развлекательных программ на телеканале «ОРТ».";
const QUOTED_TITLE =
  "Создатель российской версии реалити-шоу «Последний герой», автор его русскоязычного названия.";
const BODY_DATE = "Родился 28 января 1963 года в селе Абрамцево Московской области.";
const YEAR_SINGLE = "В 1984—1986 годах работал администратором в отделе пропаганды.";
const OTHER_QUOTED =
  "Основатель, лидер и единственный бессменный участник рок-группы «Машина времени».";
const THIRD_QUOTED =
  "Тогда же на Первом канале запустил собственную детскую телеигру «Зов джунглей», идея которой пришла ему во сне.";
const FOURTH_QUOTED =
  "Примечательно, что всю номинацию заняли программы, в производстве которых Супонев принимал непосредственное участие: помимо «КОАПП», на приз претендовали «100 %» и «Звёздный час».";
const NUMBER_FACT =
  "В базе сервиса более 85 миллионов загруженных пользователями изображений и альбомов.";
const SMALL_NUMBER = "Занимает 3 строчку официального рейтинга Meta UFC в полулёгком весе.";
const STATEMENT =
  "Они должны зарегистрироваться и пополнять свой биткойн-баланс, с которого средства списываются продавцам.";

function snapshotFacts(): Fact[] {
  const snapshot = readFixtureSnapshot("ru.wikipedia");
  const text = EXTRACT_BODY.parse(snapshot.extracts[TOPIC_TITLE]).query.pages[0]?.extract ?? "";
  const result = extractFacts(text);
  if (!result.ok) throw new Error(`Expected facts, received ${result.reason}`);

  return result.facts.map((item, index) => ({
    ...item,
    id: index + 1,
    topicId: 1,
    sourceId: SOURCE_ID,
  }));
}

function fact(
  text: string,
  factType: Fact["factType"],
  overrides: Partial<Fact> = {},
): Fact {
  return {
    id: 1,
    topicId: 1,
    sourceId: SOURCE_ID,
    text,
    snippet: text,
    section: "body",
    factType,
    difficultyHint: null,
    ...overrides,
  };
}

function mediaFile(id: number): TopicMedia {
  return {
    id,
    sourceId: 5,
    position: id,
    filePageUrl: `https://commons.wikimedia.org/wiki/File:${id}`,
    thumbUrl: `https://upload.wikimedia.org/wikipedia/commons/thumb/${id}.jpg`,
    license: "CC BY-SA 4.0",
    author: "Автор",
    caption: null,
  };
}

function request(
  mechanic: QuestionMechanic,
  overrides: Partial<QuestionRequest> = {},
): QuestionRequest {
  return { mechanic, count: RULES.questionsPerQuiz, difficulty: 2, ...overrides };
}

function input(overrides: Partial<GenerationInput> = {}): GenerationInput {
  return { topicTitle: TOPIC_TITLE, facts: snapshotFacts(), media: [mediaFile(1)], ...overrides };
}

function candidates(question: QuestionDraft) {
  return question.options.filter((option) => option.isCorrect);
}

describe("cloze questions from the snapshot", () => {
  it("builds five questions with one correct option and the quote that proves it", () => {
    const questions = generateWithRules(input(), request(QUESTION_MECHANICS.multipleChoice));

    expect(questions).toHaveLength(RULES.questionsPerQuiz);
    for (const question of questions) {
      const correct = candidates(question);

      expect(question.mechanic).toBe(QUESTION_MECHANICS.multipleChoice);
      expect(question.difficulty).toBe(2);
      expect(question.provider).toBe(LLM_PROVIDERS.rules);
      expect(question.sourceId).toBe(SOURCE_ID);
      expect(question.mediaId).toBeNull();
      expect(question.options).toHaveLength(RULES.distractors + 1);
      expect(correct).toHaveLength(1);
      expect(question.prompt.startsWith("Заполните пропуск: ")).toBe(true);
      expect(question.prompt).toContain("…");
      expect(question.explanation).toContain(correct[0].text);
    }
  });

  it("moves the correct option through the list", () => {
    const questions = generateWithRules(input(), request(QUESTION_MECHANICS.multipleChoice));

    expect(
      questions.map((question) => question.options.findIndex((option) => option.isCorrect)),
    ).toEqual([0, 1, 2, 3, 0]);
  });

  it("is deterministic: the same input gives the same questions", () => {
    const first = generateWithRules(input(), request(QUESTION_MECHANICS.multipleChoice));
    const second = generateWithRules(input(), request(QUESTION_MECHANICS.multipleChoice));

    expect(second).toEqual(first);
  });
});

function filteredFacts(): Fact[] {
  return [
    fact(LEAD_DATE, "date", { section: "lead", sourceId: 2 }),
    fact(QUOTED_TITLE, "entity", { sourceId: 3 }),
    fact(BODY_DATE, "date", { sourceId: 4 }),
    fact(YEAR_SINGLE, "date", { sourceId: 4 }),
    fact(OTHER_QUOTED, "entity", { sourceId: 5 }),
    fact(THIRD_QUOTED, "entity", { sourceId: 5 }),
    fact(FOURTH_QUOTED, "entity", { sourceId: 5 }),
  ];
}

describe("which facts a request may read", () => {
  it("takes only the requested section and copies the request difficulty", () => {
    const questions = generateWithRules(
      { topicTitle: TOPIC_TITLE, facts: filteredFacts(), media: [mediaFile(1)] },
      request(QUESTION_MECHANICS.multipleChoice, { section: "lead", difficulty: 1 }),
    );

    expect(questions).toHaveLength(1);
    expect(questions[0].explanation).toBe(LEAD_DATE);
    expect(questions[0].sourceId).toBe(2);
    expect(questions[0].difficulty).toBe(1);
  });

  it("takes only the requested fact types", () => {
    const facts = filteredFacts();
    const entitySnippets = facts
      .filter((item) => item.factType === "entity")
      .map((item) => item.snippet);
    const questions = generateWithRules(
      { topicTitle: TOPIC_TITLE, facts, media: [mediaFile(1)] },
      request(QUESTION_MECHANICS.multipleChoice, { factTypes: ["entity"], difficulty: 3 }),
    );

    expect(questions).toHaveLength(4);
    expect(questions[0].explanation).toBe(QUOTED_TITLE);
    for (const question of questions) {
      expect(entitySnippets).toContain(question.explanation);
      expect(question.difficulty).toBe(3);
    }
  });

  it("drops a fact whose type has fewer than three distractors", () => {
    const facts = [fact(NUMBER_FACT, "number", { sourceId: 1 }), fact(SMALL_NUMBER, "number", { sourceId: 1 })];
    const questions = generateWithRules(
      { topicTitle: TOPIC_TITLE, facts, media: [] },
      request(QUESTION_MECHANICS.multipleChoice),
    );

    expect(questions).toEqual([]);
  });
});

describe("true-or-myth questions from the snapshot", () => {
  it("alternates a true statement and a myth, each with the original quote", () => {
    const questions = generateWithRules(input(), request(QUESTION_MECHANICS.trueOrMyth));

    expect(questions).toHaveLength(RULES.questionsPerQuiz);
    expect(questions.map((question) => candidates(question)[0].text)).toEqual([
      "Верно",
      "Миф",
      "Верно",
      "Миф",
      "Верно",
    ]);

    for (const [index, question] of questions.entries()) {
      const statement = question.prompt.replace("Верно или миф: ", "");

      expect(question.mechanic).toBe(QUESTION_MECHANICS.trueOrMyth);
      expect(question.provider).toBe(LLM_PROVIDERS.rules);
      expect(question.sourceId).toBe(SOURCE_ID);
      expect(question.mediaId).toBeNull();
      expect(question.options.map((option) => option.text)).toEqual(["Верно", "Миф"]);
      expect(candidates(question)).toHaveLength(1);

      if (index % 2 === 0) {
        expect(statement).toBe(question.explanation);
      } else {
        expect(statement).not.toBe(question.explanation);
      }
    }
  });

  it("asks a plain statement as it is and stops when no myth can be built", () => {
    const questions = generateWithRules(
      { topicTitle: TOPIC_TITLE, facts: [fact(STATEMENT, "statement", { sourceId: 3 })], media: [] },
      request(QUESTION_MECHANICS.trueOrMyth),
    );

    expect(questions).toHaveLength(1);
    expect(questions[0].prompt).toBe(`Верно или миф: ${STATEMENT}`);
    expect(questions[0].sourceId).toBe(3);
    expect(candidates(questions[0])[0].text).toBe("Верно");
  });
});

describe("guess-by-image questions from the snapshot", () => {
  it("asks about every stored file and keeps the topic as the only right answer", () => {
    const lead = snapshotFacts().find((item) => item.section === "lead");
    const questions = generateWithRules(
      input({ media: [mediaFile(7), mediaFile(8)] }),
      request(QUESTION_MECHANICS.guessByImage),
    );

    expect(questions.map((question) => question.mediaId)).toEqual([7, 8]);
    for (const question of questions) {
      const correct = candidates(question);

      expect(question.mechanic).toBe(QUESTION_MECHANICS.guessByImage);
      expect(question.provider).toBe(LLM_PROVIDERS.rules);
      expect(question.prompt).toBe("Что это за тема?");
      expect(question.sourceId).toBe(SOURCE_ID);
      expect(question.explanation).toBe(lead?.snippet);
      expect(question.options).toHaveLength(RULES.distractors + 1);
      expect(correct).toHaveLength(1);
      expect(correct[0].text).toBe(TOPIC_TITLE);
    }

    const wrong = questions[0].options.filter((option) => !option.isCorrect);
    for (const option of wrong) {
      expect(option.text.toLowerCase()).not.toMatch(/супон|серге|евген/);
    }
  });

  it("makes one question per file and no more than asked", () => {
    const questions = generateWithRules(
      input({ media: [mediaFile(7), mediaFile(8)] }),
      request(QUESTION_MECHANICS.guessByImage, { count: 1 }),
    );

    expect(questions.map((question) => question.mediaId)).toEqual([7]);
  });

  it("gives no question without a file or without three names", () => {
    const noMedia = generateWithRules(
      input({ media: [] }),
      request(QUESTION_MECHANICS.guessByImage),
    );
    const noNames = generateWithRules(
      {
        topicTitle: TOPIC_TITLE,
        facts: [fact(STATEMENT, "statement", { sourceId: 3 })],
        media: [mediaFile(7)],
      },
      request(QUESTION_MECHANICS.guessByImage),
    );

    expect(noMedia).toEqual([]);
    expect(noNames).toEqual([]);
  });
});
