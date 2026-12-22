import { describe, expect, it } from "vitest";
import {
  LLM_PROVIDERS,
  QUIZ_GENERATION_STATES,
  QUIZ_READINESS,
  QUIZ_STRATEGIES,
} from "../consts";
import { saveTopicSources } from "./materials";
import { countQuestions, listQuestions, updateQuestion } from "./questions";
import { createQuizSet } from "./quiz-sets";
import { getQuiz, saveQuiz, setQuizReadiness } from "./quizzes";
import {
  ARTICLE_SOURCE,
  FETCHED_AT,
  questionInput,
  seedQuiz,
  topic,
  useTestDatabase,
} from "./test-support";
import { saveFeed } from "./topics";

useTestDatabase();

describe("question storage", () => {
  it("counts the questions of a quiz", () => {
    const [stored] = saveFeed("ru.wikipedia", [topic("Тема")]);
    const [article] = saveTopicSources(stored.id, [ARTICLE_SOURCE], FETCHED_AT);
    const set = createQuizSet(stored.id, LLM_PROVIDERS.rules, FETCHED_AT);

    const empty = saveQuiz(set.id, {
      title: "Пустая",
      strategy: QUIZ_STRATEGIES.leadFacts,
      mechanicMix: {},
      difficulty: 1,
      provider: LLM_PROVIDERS.rules,
      questions: [],
    });
    const filled = saveQuiz(set.id, {
      title: "Разминка",
      strategy: QUIZ_STRATEGIES.leadFacts,
      mechanicMix: { multiple_choice: 2 },
      difficulty: 1,
      provider: LLM_PROVIDERS.rules,
      questions: [questionInput(article.id), questionInput(article.id)],
    });

    expect(countQuestions(empty.id)).toBe(0);
    expect(countQuestions(filled.id)).toBe(2);
  });

  it("saves an edited question, marks both question and quiz edited, and returns the quiz to draft", () => {
    const { quiz } = seedQuiz(2);
    setQuizReadiness(quiz.id, QUIZ_READINESS.ready);
    const [first] = listQuestions(quiz.id);

    const saved = updateQuestion(first.id, {
      prompt: "Новый текст вопроса",
      options: first.options.map((option, index) => ({
        id: option.id,
        text: index === 0 ? "1953" : option.text,
        isCorrect: index === 1,
      })),
    });

    expect(saved.changed).toBe(true);
    expect(saved.question.prompt).toBe("Новый текст вопроса");
    expect(saved.question.state).toBe("edited");
    expect(saved.question.options.map((option) => ({ text: option.text, isCorrect: option.isCorrect }))).toEqual([
      { text: "1953", isCorrect: false },
      { text: "1961", isCorrect: true },
    ]);
    expect(getQuiz(quiz.id)).toMatchObject({
      generationState: QUIZ_GENERATION_STATES.edited,
      readiness: QUIZ_READINESS.draft,
    });
    const questions = listQuestions(quiz.id);
    expect(questions[0].state).toBe("edited");
    expect(questions[1].state).toBe("generated");
  });

  it("leaves a question untouched when the save changes nothing", () => {
    const { quiz } = seedQuiz();
    const [first] = listQuestions(quiz.id);

    const saved = updateQuestion(first.id, {
      prompt: first.prompt,
      options: first.options.map((option) => ({
        id: option.id,
        text: option.text,
        isCorrect: option.isCorrect,
      })),
    });

    expect(saved.changed).toBe(false);
    expect(saved.question.state).toBe("generated");
    expect(getQuiz(quiz.id)?.generationState).toBe(QUIZ_GENERATION_STATES.generated);
  });

  it("rejects an option that belongs to another question", () => {
    const { quiz } = seedQuiz(2);
    const [first, second] = listQuestions(quiz.id);

    expect(() =>
      updateQuestion(first.id, {
        prompt: first.prompt,
        options: [
          { id: first.options[0].id, text: first.options[0].text, isCorrect: true },
          { id: second.options[0].id, text: "Чужой вариант", isCorrect: false },
        ],
      }),
    ).toThrowError(/options do not match/);
  });
});
