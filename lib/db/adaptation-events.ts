import type { AdaptationReason, AdaptationScope, AdaptationTrigger } from "../consts";
import { getDb } from "./client";

/** One change a signal made: the values before and after, why it happened and what caused it. */
export type AdaptationEventInput = {
  createdAt: string;
  scope: AdaptationScope;
  key: string;
  before: number;
  after: number;
  reason: AdaptationReason;
  trigger: AdaptationTrigger;
  payload: Record<string, unknown>;
};

/** Appends one row to the adaptation log; the screen reads the log newest first. */
export function saveAdaptationEvent(input: AdaptationEventInput): void {
  getDb()
    .prepare(
      `INSERT INTO adaptation_events
         (created_at, scope, key, before, after, reason, trigger, payload_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.createdAt,
      input.scope,
      input.key,
      JSON.stringify(input.before),
      JSON.stringify(input.after),
      input.reason,
      input.trigger,
      JSON.stringify(input.payload),
    );
}
