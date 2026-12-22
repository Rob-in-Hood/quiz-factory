import type {
  AiFallbackReason,
  FactSection,
  FactType,
  LlmProvider,
  QuestionMechanic,
} from "../../consts";
import type { Fact, TopicMedia } from "../../db/repo";

/** One answer option: the editor edits the text, the player checks `isCorrect`. */
export type QuestionOptionDraft = {
  text: string;
  mediaId: number | null;
  isCorrect: boolean;
};

/** A question as a provider leaves it: the fact it cites and the file it shows stay attached. */
export type QuestionDraft = {
  mechanic: QuestionMechanic;
  prompt: string;
  /** The exact article sentence that proves the answer; screens show it as the source quote. */
  explanation: string;
  sourceId: number;
  mediaId: number | null;
  difficulty: number;
  /** Who wrote the wording: `pollinations` or the instant `rules` fallback. */
  provider: LlmProvider;
  options: QuestionOptionDraft[];
};

/** Token counts Pollinations reported for one reply; stored with the generation run. */
export type AiUsage = {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
};

/** One quiz and who wrote it: `fallback` names why rules answered when the AI did not. */
export type QuestionGeneration = {
  provider: LlmProvider;
  questions: QuestionDraft[];
  usage: AiUsage | null;
  fallback: { reason: AiFallbackReason; retryAfterMs: number } | null;
};

/** What a provider may use: the topic title, its stored facts and its gallery. */
export type GenerationInput = {
  topicTitle: string;
  facts: readonly Fact[];
  media: readonly TopicMedia[];
};

/** What one provider call should build: the mechanic, the count and which facts it may read. */
export type QuestionRequest = {
  mechanic: QuestionMechanic;
  count: number;
  difficulty: number;
  /** Restrict to lead or body facts; omitted means both. */
  section?: FactSection;
  /** Restrict to these fact types; omitted means every type the mechanic can use. */
  factTypes?: readonly FactType[];
};
