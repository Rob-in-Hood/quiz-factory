import { describe, expect, it } from "vitest";
import { ACCURACY_REJECTION_REASONS, LLM_PROVIDERS, QUESTION_MECHANICS } from "../consts";
import type { Fact, TopicMedia } from "../db/repo";
import { checkAccuracy, filterAccurate } from "./gate";
import type { GenerationInput, QuestionDraft, QuestionOptionDraft } from "./providers/types";

const TOPIC = "Супонев, Сергей Евгеньевич";
const BIRTH = "Родился 28 января 1963 года в селе Абрамцево Московской области.";
const YEARS =
  "В 1998—2001 годах — руководитель дирекции детских и развлекательных программ на телеканале «ОРТ».";
const ACCENTED =
  "Серге́й Евге́ньевич Супо́нев (28 января 1963, Хотьково) — советский и российский телеведущий.";
const GROUPED =
  "На трекере зарегистрировано 2 702 951 раздач (из которых 2 645 998 «живых»), суммарный размер раздач трекера составляет более 6,707 ПБ.";

function fact(id: number, text: string): Fact {
  return {
    id,
    topicId: 1,
    sourceId: 10,
    text,
    snippet: text,
    section: "body",
    factType: "date",
    difficultyHint: null,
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

function input(overrides: Partial<GenerationInput> = {}): GenerationInput {
  return {
    topicTitle: TOPIC,
    facts: [fact(1, BIRTH), fact(2, YEARS)],
    media: [mediaFile(7), mediaFile(8)],
    ...overrides,
  };
}

function draft(overrides: Partial<QuestionDraft> = {}): QuestionDraft {
  return {
    mechanic: QUESTION_MECHANICS.multipleChoice,
    prompt: "",
    explanation: "",
    sourceId: 10,
    mediaId: null,
    difficulty: 2,
    provider: LLM_PROVIDERS.pollinations,
    options: [],
    ...overrides,
  };
}

function clozeOptions(answer: string): QuestionOptionDraft[] {
  return [answer, "1958", "1971", "1965"].map((text, index) => ({
    text,
    mediaId: null,
    isCorrect: index === 0,
  }));
}

function truthDraft(statement: string, truth: boolean, explanation: string): QuestionDraft {
  return draft({
    mechanic: QUESTION_MECHANICS.trueOrMyth,
    prompt: `Верно или миф: ${statement}`,
    explanation,
    options: [
      { text: "Верно", mediaId: null, isCorrect: truth },
      { text: "Миф", mediaId: null, isCorrect: !truth },
    ],
  });
}

function guessDraft(answer: string, mediaId: number | null): QuestionDraft {
  const wrong = ["«Машина времени»", "«Последний герой»", "Kraken"];
  return draft({
    mechanic: QUESTION_MECHANICS.guessByImage,
    prompt: "Что это за тема?",
    explanation: BIRTH,
    mediaId,
    options: [
      { text: answer, mediaId: null, isCorrect: true },
      ...wrong.map((text) => ({ text, mediaId: null, isCorrect: false })),
    ],
  });
}

function rejected(reason: string) {
  return { accurate: false, reason };
}

describe("cloze questions", () => {
  it("keeps a question whose answer and numbers stand in the quote", () => {
    const question = draft({
      prompt: "Заполните пропуск: Родился 28 января … года в селе Абрамцево Московской области.",
      explanation: BIRTH,
      options: clozeOptions("1963"),
    });

    expect(checkAccuracy(question, input())).toEqual({ accurate: true });
  });

  it("ignores case and stress marks when it looks for the answer", () => {
    const question = draft({
      prompt:
        "Заполните пропуск: Сергей Евгеньевич … (28 января 1963) — советский и российский телеведущий.",
      explanation: ACCENTED,
      options: clozeOptions("Супонев"),
    });

    expect(checkAccuracy(question, input())).toEqual({ accurate: true });
  });

  it("compares counts by value, so grouping does not matter", () => {
    const question = draft({
      prompt:
        "Заполните пропуск: На трекере зарегистрировано … раздач (из которых 2 645 998 «живых»), суммарный размер раздач трекера составляет более 6,707 ПБ.",
      explanation: GROUPED,
      options: clozeOptions("2702951"),
    });

    expect(checkAccuracy(question, input())).toEqual({ accurate: true });
  });

  it("drops a question whose answer the quote does not hold", () => {
    const question = draft({
      prompt: "Заполните пропуск: Родился 28 января … года в селе Абрамцево Московской области.",
      explanation: BIRTH,
      options: clozeOptions("1958"),
    });

    expect(checkAccuracy(question, input())).toEqual(
      rejected(ACCURACY_REJECTION_REASONS.answer_not_in_quote),
    );
  });

  it("drops a question whose prompt carries a number the quote does not hold", () => {
    const question = draft({
      prompt: "Заполните пропуск: Родился 14 января … года в селе Абрамцево Московской области.",
      explanation: BIRTH,
      options: clozeOptions("1963"),
    });

    expect(checkAccuracy(question, input())).toEqual(
      rejected(ACCURACY_REJECTION_REASONS.number_not_in_quote),
    );
  });

  it("drops a question without a single correct option", () => {
    const shared = {
      prompt: "Заполните пропуск: Родился 28 января … года в селе Абрамцево Московской области.",
      explanation: BIRTH,
    };
    const twoCorrect = clozeOptions("1963").map((option) => ({
      ...option,
      isCorrect: option.text === "1963" || option.text === "1958",
    }));
    const noneCorrect = clozeOptions("1963").map((option) => ({ ...option, isCorrect: false }));

    for (const options of [twoCorrect, noneCorrect]) {
      expect(checkAccuracy(draft({ ...shared, options }), input())).toEqual(
        rejected(ACCURACY_REJECTION_REASONS.no_single_answer),
      );
    }
  });
});

describe("true-or-myth questions", () => {
  it("keeps a true statement that is the quote", () => {
    expect(checkAccuracy(truthDraft(BIRTH, true, BIRTH), input())).toEqual({ accurate: true });
  });

  it("drops a true statement the quote does not hold", () => {
    const question = truthDraft("Родился 28 января 1963 года в городе Москве.", true, BIRTH);

    expect(checkAccuracy(question, input())).toEqual(
      rejected(ACCURACY_REJECTION_REASONS.statement_not_in_quote),
    );
  });

  it("keeps a myth that swaps a value for another one of the material", () => {
    const statement =
      "В 1998—1963 годах — руководитель дирекции детских и развлекательных программ на телеканале «ОРТ».";

    expect(checkAccuracy(truthDraft(statement, false, YEARS), input())).toEqual({
      accurate: true,
    });
  });

  it("drops a myth that repeats the quote", () => {
    expect(checkAccuracy(truthDraft(YEARS, false, YEARS), input())).toEqual(
      rejected(ACCURACY_REJECTION_REASONS.myth_matches_quote),
    );
  });

  it("drops a myth with a number the material does not hold", () => {
    const statement =
      "В 1998—1958 годах — руководитель дирекции детских и развлекательных программ на телеканале «ОРТ».";

    expect(checkAccuracy(truthDraft(statement, false, YEARS), input())).toEqual(
      rejected(ACCURACY_REJECTION_REASONS.number_not_in_material),
    );
  });

  it("drops a true-or-myth question with another label", () => {
    const question = draft({
      mechanic: QUESTION_MECHANICS.trueOrMyth,
      prompt: `Верно или миф: ${BIRTH}`,
      explanation: BIRTH,
      options: [
        { text: "Верно", mediaId: null, isCorrect: false },
        { text: "Правда", mediaId: null, isCorrect: true },
      ],
    });

    expect(checkAccuracy(question, input())).toEqual(
      rejected(ACCURACY_REJECTION_REASONS.unknown_truth_label),
    );
  });
});

describe("guess-by-image questions", () => {
  it("keeps a question that names the topic and shows a file of the gallery", () => {
    expect(checkAccuracy(guessDraft(TOPIC, 7), input())).toEqual({ accurate: true });
  });

  it("drops a question whose right answer is another name", () => {
    expect(checkAccuracy(guessDraft("«Машина времени»", 7), input())).toEqual(
      rejected(ACCURACY_REJECTION_REASONS.answer_not_topic),
    );
  });

  it("drops a question whose file is not in the gallery", () => {
    for (const mediaId of [99, null]) {
      expect(checkAccuracy(guessDraft(TOPIC, mediaId), input())).toEqual(
        rejected(ACCURACY_REJECTION_REASONS.media_not_in_gallery),
      );
    }
  });
});

describe("filterAccurate", () => {
  it("keeps the accurate questions and names the rule each dropped one broke", () => {
    const accurate = draft({
      prompt: "Заполните пропуск: Родился 28 января … года в селе Абрамцево Московской области.",
      explanation: BIRTH,
      options: clozeOptions("1963"),
    });
    const wrongAnswer = draft({
      prompt: "Заполните пропуск: Родился 28 января … года в селе Абрамцево Московской области.",
      explanation: BIRTH,
      options: clozeOptions("1958"),
    });
    const wrongNumber = draft({
      prompt: "Заполните пропуск: Родился 14 января … года в селе Абрамцево Московской области.",
      explanation: BIRTH,
      options: clozeOptions("1963"),
    });

    const result = filterAccurate([accurate, wrongAnswer, wrongNumber], input());

    expect(result.kept).toEqual([accurate]);
    expect(result.rejected.map((item) => item.question)).toEqual([wrongAnswer, wrongNumber]);
    expect(result.rejected.map((item) => item.reason)).toEqual([
      ACCURACY_REJECTION_REASONS.answer_not_in_quote,
      ACCURACY_REJECTION_REASONS.number_not_in_quote,
    ]);
  });
});
