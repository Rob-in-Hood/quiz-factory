import type { GenerationErrorReason, RunStage } from "../consts";

/** Упавший запуск: этап, на котором он остановился, и причина — до того, как экран превратит их в русский текст. */
export class GenerationError extends Error {
  readonly reason: GenerationErrorReason;
  readonly stage: RunStage | null;
  /** Викторина, к которой относится сбой; `null`, когда сбой не про одну викторину. */
  readonly subject: string | null;

  constructor(
    reason: GenerationErrorReason,
    options: { stage: RunStage | null; subject?: string; cause?: unknown },
  ) {
    super(
      `Generation failed: ${reason}${options.stage === null ? "" : ` (${options.stage})`}`,
      { cause: options.cause },
    );
    this.name = "GenerationError";
    this.reason = reason;
    this.stage = options.stage;
    this.subject = options.subject ?? null;
  }
}
