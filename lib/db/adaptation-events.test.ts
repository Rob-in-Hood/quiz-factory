import { describe, expect, it } from "vitest";
import {
  ADAPTATION_KEYS,
  ADAPTATION_REASONS,
  ADAPTATION_SCOPES,
  ADAPTATION_TRIGGERS,
} from "../consts";
import {
  listAdaptationEvents,
  saveAdaptationEvent,
  type AdaptationEventInput,
} from "./adaptation-events";
import { getDb } from "./client";
import { useTestDatabase } from "./test-support";

useTestDatabase();

function save(overrides: Partial<AdaptationEventInput> = {}): void {
  saveAdaptationEvent({
    createdAt: "2026-12-23T10:00:00.000Z",
    scope: ADAPTATION_SCOPES.global,
    key: ADAPTATION_KEYS.difficultyBias,
    before: 0,
    after: -1,
    reason: ADAPTATION_REASONS.attemptAccuracy,
    trigger: ADAPTATION_TRIGGERS.player,
    payload: { attemptId: 3, accuracy: 0.35, attempts: 2 },
    ...overrides,
  });
}

describe("listAdaptationEvents", () => {
  it("returns nothing while no move is logged", () => {
    expect(listAdaptationEvents()).toEqual([]);
  });

  it("returns the newest move first with the values and the payload", () => {
    save({ createdAt: "2026-12-23T10:00:00.000Z", before: 0, after: -1 });
    save({
      createdAt: "2026-12-23T11:00:00.000Z",
      before: -1,
      after: 0,
      payload: { attemptId: 4, accuracy: 0.6, attempts: 3 },
    });

    const events = listAdaptationEvents();

    expect(events.map((event) => event.createdAt)).toEqual([
      "2026-12-23T11:00:00.000Z",
      "2026-12-23T10:00:00.000Z",
    ]);
    expect(events[0]).toMatchObject({
      scope: ADAPTATION_SCOPES.global,
      key: ADAPTATION_KEYS.difficultyBias,
      before: -1,
      after: 0,
      reason: ADAPTATION_REASONS.attemptAccuracy,
      trigger: ADAPTATION_TRIGGERS.player,
      payload: { attemptId: 4, accuracy: 0.6, attempts: 3 },
    });
  });

  it("returns a manual reset event with an empty payload", () => {
    save({
      before: -1,
      after: 0,
      reason: ADAPTATION_REASONS.manualReset,
      trigger: ADAPTATION_TRIGGERS.reset,
      payload: {},
    });

    const [event] = listAdaptationEvents();

    expect(event).toMatchObject({
      key: ADAPTATION_KEYS.difficultyBias,
      before: -1,
      after: 0,
      reason: ADAPTATION_REASONS.manualReset,
      trigger: ADAPTATION_TRIGGERS.reset,
      payload: {},
    });
  });

  it("keeps the later row on top when two moves share a moment", () => {
    save({ before: 0, after: -1 });
    save({ before: -1, after: 0 });

    const events = listAdaptationEvents();

    expect(events.map((event) => event.id)).toEqual([2, 1]);
    expect(events[0].before).toBe(-1);
  });

  it("stops at the limit", () => {
    save({ createdAt: "2026-12-23T10:00:00.000Z", before: 0, after: -1 });
    save({ createdAt: "2026-12-23T11:00:00.000Z", before: -1, after: 0 });
    save({ createdAt: "2026-12-23T12:00:00.000Z", before: 0, after: 1 });

    expect(listAdaptationEvents(2).map((event) => event.createdAt)).toEqual([
      "2026-12-23T12:00:00.000Z",
      "2026-12-23T11:00:00.000Z",
    ]);
  });

  it("rejects a row whose before value is not a number", () => {
    getDb()
      .prepare(
        `INSERT INTO adaptation_events
           (created_at, scope, key, before, after, reason, trigger, payload_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        "2026-12-23T10:00:00.000Z",
        "global",
        "difficulty_bias",
        JSON.stringify("ноль"),
        JSON.stringify(-1),
        "attempt_accuracy",
        "player",
        "{}",
      );

    expect(() => listAdaptationEvents()).toThrow(/before/);
  });

  it("rejects a trigger the screen does not know", () => {
    getDb()
      .prepare(
        `INSERT INTO adaptation_events
           (created_at, scope, key, before, after, reason, trigger, payload_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        "2026-12-23T10:00:00.000Z",
        "global",
        "difficulty_bias",
        JSON.stringify(0),
        JSON.stringify(-1),
        "attempt_accuracy",
        "editor",
        "{}",
      );

    expect(() => listAdaptationEvents()).toThrow(/trigger/);
  });
});
