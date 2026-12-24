import {
  ADAPTATION_EVENTS,
  ADAPTATION_REASONS,
  ADAPTATION_SCOPES,
  ADAPTATION_TRIGGERS,
  type AdaptationReason,
  type AdaptationScope,
  type AdaptationTrigger,
} from "../consts";
import { getDb } from "./client";
import { asNumber, asText } from "./sql";

const EVENT_COLUMNS =
  "id, created_at, scope, key, before, after, reason, trigger, payload_json";

/** Одно изменение от сигнала: значения до и после, причина и повод. */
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

/** Одно сохранённое изменение: параметр, значения до и после, причина и повод. */
export type AdaptationEvent = AdaptationEventInput & { id: number };

/** Добавляет одну строку в журнал адаптации; экран читает журнал, начиная с новых. */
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

/** Журнал адаптации, сначала новые; два сдвига в один момент оставляют сверху строку с большим id. */
export function listAdaptationEvents(limit: number = ADAPTATION_EVENTS.limit): AdaptationEvent[] {
  return getDb()
    .prepare(
      `SELECT ${EVENT_COLUMNS} FROM adaptation_events
        ORDER BY created_at DESC, id DESC
        LIMIT ?`,
    )
    .all(limit)
    .map(mapEvent);
}

function mapEvent(row: Record<string, unknown>): AdaptationEvent {
  return {
    id: asNumber(row.id),
    createdAt: asText(row.created_at),
    scope: asScope(row.scope),
    key: asText(row.key),
    before: asJsonNumber(row.before, "before"),
    after: asJsonNumber(row.after, "after"),
    reason: asReason(row.reason),
    trigger: asTrigger(row.trigger),
    payload: asPayload(row.payload_json),
  };
}

function asScope(value: unknown): AdaptationScope {
  const scope = asText(value);
  if (scope !== ADAPTATION_SCOPES.global) {
    throw new TypeError(`Unknown adaptation scope: ${scope}`);
  }
  return scope;
}

function asTrigger(value: unknown): AdaptationTrigger {
  const trigger = asText(value);
  if (trigger !== ADAPTATION_TRIGGERS.player && trigger !== ADAPTATION_TRIGGERS.reset) {
    throw new TypeError(`Unknown adaptation trigger: ${trigger}`);
  }
  return trigger;
}

function asReason(value: unknown): AdaptationReason {
  const reason = asText(value);
  if (reason !== ADAPTATION_REASONS.attemptAccuracy && reason !== ADAPTATION_REASONS.manualReset) {
    throw new TypeError(`Unknown adaptation reason: ${reason}`);
  }
  return reason;
}

/** `before` и `after` — числа в JSON, как их записал `saveAdaptationEvent`. */
function asJsonNumber(value: unknown, column: string): number {
  const parsed: unknown = JSON.parse(asText(value));
  if (typeof parsed !== "number" || !Number.isFinite(parsed)) {
    throw new TypeError(`${column} must hold a JSON number`);
  }
  return parsed;
}

function asPayload(value: unknown): Record<string, unknown> {
  if (value === null || value === undefined) return {};
  const parsed: unknown = JSON.parse(asText(value));
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new TypeError("payload_json must hold a JSON object");
  }
  return parsed as Record<string, unknown>;
}
