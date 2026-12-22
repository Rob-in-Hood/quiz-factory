import type { GenerationErrorReason, RunStage } from "../consts";

/** A failed run: the stage that stopped and why, before the screen turns it into Russian copy. */
export class GenerationError extends Error {
  readonly reason: GenerationErrorReason;
  readonly stage: RunStage | null;
  /** The quiz the failure is about; `null` when it is not about one quiz. */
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
