import { describe, expect, it } from "vitest";
import type { FactCandidate } from "../types";
import { listFacts, saveFacts } from "./facts";
import { saveTopicSources } from "./materials";
import {
  ARTICLE_SOURCE,
  FETCHED_AT,
  topic,
  topicWithArticle,
  useTestDatabase,
} from "./test-support";
import { saveFeed } from "./topics";

useTestDatabase();

const FACT: FactCandidate = {
  text: "Родился 28 января 1963 года в селе Абрамцево Московской области.",
  snippet: "Родился 28 января 1963 года в селе Абрамцево Московской области.",
  section: "lead",
  factType: "date",
  difficultyHint: null,
};

describe("facts", () => {
  it("stores the facts in article order with their section, type and hint", () => {
    const { topicId, sourceId } = topicWithArticle();
    const second: FactCandidate = {
      ...FACT,
      snippet: "В 1984—1986 годах работал администратором в отделе пропаганды.",
      text: "В 1984—1986 годах работал администратором в отделе пропаганды.",
      section: "body",
      factType: "number",
      difficultyHint: 2,
    };

    saveFacts(topicId, sourceId, [FACT, second]);

    expect(listFacts(topicId)).toMatchObject([
      {
        sourceId,
        text: FACT.text,
        snippet: FACT.snippet,
        section: "lead",
        factType: "date",
        difficultyHint: null,
      },
      {
        sourceId,
        snippet: second.snippet,
        section: "body",
        factType: "number",
        difficultyHint: 2,
      },
    ]);
  });

  it("replaces the facts of a topic and leaves another topic's facts alone", () => {
    const [first, other] = saveFeed("ru.wikipedia", [topic("Тема"), topic("Другая")]);
    const [firstArticle] = saveTopicSources(first.id, [ARTICLE_SOURCE], FETCHED_AT);
    const [otherArticle] = saveTopicSources(
      other.id,
      [
        {
          ...ARTICLE_SOURCE,
          title: "Другая",
          url: "https://ru.wikipedia.org/wiki/Другая",
        },
      ],
      FETCHED_AT,
    );
    saveFacts(first.id, firstArticle.id, [FACT]);
    saveFacts(other.id, otherArticle.id, [FACT]);

    saveFacts(first.id, firstArticle.id, [{ ...FACT, text: "Новая цитата", snippet: "Новая цитата" }]);

    expect(listFacts(first.id).map((fact) => fact.snippet)).toEqual(["Новая цитата"]);
    expect(listFacts(other.id).map((fact) => fact.snippet)).toEqual([FACT.snippet]);
  });

  it("clears the facts when an extraction gives none", () => {
    const { topicId, sourceId } = topicWithArticle();
    saveFacts(topicId, sourceId, [FACT]);

    saveFacts(topicId, sourceId, []);

    expect(listFacts(topicId)).toEqual([]);
  });

  it("removes the facts with their topic", () => {
    const { topicId, sourceId } = topicWithArticle();
    saveFacts(topicId, sourceId, [FACT]);

    saveFeed("ru.wikipedia", []);

    expect(listFacts(topicId)).toEqual([]);
  });
});
