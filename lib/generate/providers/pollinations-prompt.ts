import { POLLINATIONS, QUESTION_MECHANICS, type QuestionMechanic } from "../../consts";
import type { Fact } from "../../db/repo";
import type { GenerationInput, QuestionRequest } from "./types";

const SYSTEM_PROMPT =
  "Ты составляешь вопросы для викторины по статье Википедии. " +
  "Опирайся только на факты из сообщения пользователя, ничего не придумывай. " +
  "Ответь только JSON без пояснений и без разметки.";

const MECHANIC_BRIEF: Record<QuestionMechanic, string> = {
  [QUESTION_MECHANICS.multipleChoice]:
    "Вид вопроса «Заполните пропуск». Возьми одно предложение факта и замени в нём один год, число или название на «…». " +
    "prompt — предложение с пропуском, answer — пропущенное значение дословно из этого предложения, " +
    "distractors — три неверных значения того же типа (для чисел — близкого порядка), которых нет в предложении. " +
    "mediaId — null.",
  [QUESTION_MECHANICS.trueOrMyth]:
    "Вид вопроса «Верно или миф». prompt — утверждение без слов «Верно или миф:». " +
    "Для половины вопросов возьми предложение факта дословно и поставь answer «Верно». " +
    "Для остальных замени в предложении одно значение на другое правдоподобное из материала и поставь answer «Миф». " +
    "distractors — [], mediaId — null.",
  [QUESTION_MECHANICS.guessByImage]:
    "Вид вопроса «Что это за тема?». prompt — «Что это за тема?», mediaId — один из переданных файлов, " +
    "answer — название темы, distractors — три названия других тем или имена из статьи, не совпадающие с темой. " +
    "factId — факт из вступления, который называет тему.",
};

/** The request body of one quiz: the model and the two messages that carry the facts. */
export function buildRequest(
  input: GenerationInput,
  request: QuestionRequest,
  facts: readonly Fact[],
) {
  return {
    model: POLLINATIONS.model,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userPrompt(input, request, facts) },
    ],
  };
}

/** The prompt carries the facts, so the quote and the source always come from the database. */
function userPrompt(
  input: GenerationInput,
  request: QuestionRequest,
  facts: readonly Fact[],
): string {
  const lines = [
    `Тема: «${input.topicTitle}».`,
    `Составь ${request.count} вопросов, сложность ${request.difficulty} из 3.`,
    MECHANIC_BRIEF[request.mechanic],
    "",
    "Факты (factId, тип, раздел):",
  ];

  for (const fact of facts) {
    lines.push(`[${fact.id}] (${fact.factType}, ${fact.section}) ${fact.text}`);
  }

  if (request.mechanic === QUESTION_MECHANICS.guessByImage) {
    lines.push("", "Файлы (mediaId):");
    for (const file of input.media) {
      lines.push(`[${file.id}]${file.caption ? ` ${file.caption}` : ""}`);
    }
  }

  lines.push(
    "",
    "Ответь JSON:",
    '{"questions":[{"factId":12,"mediaId":null,"prompt":"…","answer":"…","distractors":["…","…","…"]}]}',
  );
  return lines.join("\n");
}
