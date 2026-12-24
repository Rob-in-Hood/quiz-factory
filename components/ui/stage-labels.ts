import { RUN_STAGES, type RunStage } from "../../lib/consts";

/** Упавший этап говорит одним голосом и на панели ошибки, и на странице темы. */
export const STAGE_LABELS: Record<RunStage, string> = {
  [RUN_STAGES.sources]: "источники",
  [RUN_STAGES.facts]: "факты",
  [RUN_STAGES.questions]: "вопросы",
  [RUN_STAGES.media]: "медиа",
};
