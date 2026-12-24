import { LLM_PROVIDERS, type LlmProvider } from "../consts";
import type { QuestionInput, QuizInput } from "../db/repo";
import type { AiUsage } from "../types";
import { generateWithPollinations } from "./providers/pollinations";
import { generateWithRules } from "./providers/rules";
import type {
  GenerationInput,
  QuestionDraft,
  QuestionGeneration,
  QuestionRequest,
} from "./providers/types";
import { mechanicMix, type QuizTemplate } from "./templates";

/** Одна викторина от провайдера: кто её написал, её вопросы и потраченные токены. */
export type TemplateGeneration = {
  provider: LlmProvider;
  questions: QuestionDraft[];
  usage: AiUsage | null;
};

/** Части одной викторины: вопросы идут в порядке частей шаблона. */
export async function generateQuiz(
  input: GenerationInput,
  template: QuizTemplate,
  provider: LlmProvider,
): Promise<TemplateGeneration> {
  const questions: QuestionDraft[] = [];
  let usage: AiUsage | null = null;

  for (const part of template.parts) {
    const generation = await generatePart(input, part, provider);
    questions.push(...generation.questions);
    usage = addUsage(usage, generation.usage);
  }

  return { provider: quizProvider(provider, questions), questions, usage };
}

/** Превращает собранную викторину в строки, которыми она станет: набор механик берётся из её шаблона. */
export function toQuizInput(template: QuizTemplate, generation: TemplateGeneration): QuizInput {
  return {
    title: template.title,
    strategy: template.strategy,
    mechanicMix: mechanicMix(template),
    difficulty: template.difficulty,
    provider: generation.provider,
    questions: generation.questions.map(toQuestionInput),
  };
}

async function generatePart(
  input: GenerationInput,
  request: QuestionRequest,
  provider: LlmProvider,
): Promise<QuestionGeneration> {
  if (provider === LLM_PROVIDERS.rules) {
    return {
      provider: LLM_PROVIDERS.rules,
      questions: generateWithRules(input, request),
      usage: null,
      fallback: null,
    };
  }

  return generateWithPollinations(input, request);
}

/** Викторина считается написанной правилами, если хотя бы один её вопрос пришёл из мгновенного запасного пути. */
function quizProvider(provider: LlmProvider, questions: readonly QuestionDraft[]): LlmProvider {
  if (provider === LLM_PROVIDERS.rules) return LLM_PROVIDERS.rules;

  return questions.every((question) => question.provider === LLM_PROVIDERS.pollinations)
    ? LLM_PROVIDERS.pollinations
    : LLM_PROVIDERS.rules;
}

function addUsage(total: AiUsage | null, usage: AiUsage | null): AiUsage | null {
  if (usage === null) return total;
  if (total === null) return { ...usage };

  return {
    promptTokens: total.promptTokens + usage.promptTokens,
    completionTokens: total.completionTokens + usage.completionTokens,
    totalTokens: total.totalTokens + usage.totalTokens,
  };
}

function toQuestionInput(draft: QuestionDraft): QuestionInput {
  return {
    mechanic: draft.mechanic,
    prompt: draft.prompt,
    explanation: draft.explanation,
    sourceId: draft.sourceId,
    mediaId: draft.mediaId,
    difficulty: draft.difficulty,
    options: draft.options.map((option) => ({
      text: option.text,
      mediaId: option.mediaId,
      isCorrect: option.isCorrect,
    })),
  };
}
