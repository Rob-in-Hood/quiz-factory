import { RUN_STAGES, type RunStage } from "../../lib/consts";

/** A failed stage speaks with one voice on the error panel and on the topic screen. */
export const STAGE_LABELS: Record<RunStage, string> = {
  [RUN_STAGES.sources]: "источники",
  [RUN_STAGES.facts]: "факты",
  [RUN_STAGES.questions]: "вопросы",
  [RUN_STAGES.media]: "медиа",
};
