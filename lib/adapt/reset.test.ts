import { describe, expect, it } from "vitest";
import {
  ADAPTATION_KEYS,
  ADAPTATION_REASONS,
  ADAPTATION_SCOPES,
  ADAPTATION_TRIGGERS,
} from "../consts";
import { listAdaptationEvents, saveAdaptationEvent } from "../db/adaptation-events";
import { getDb } from "../db/client";
import { asNumber } from "../db/sql";
import { useTestDatabase } from "../db/test-support";
import { resetAdaptation } from "./reset";
import { readAdaptationParams, writeAdaptationValue } from "./state";

useTestDatabase();

const INITIAL = { abilityStart: 2, stepUp: 1, stepDown: -1, difficultyBias: 0 };

function write(key: string, value: number): void {
  writeAdaptationValue({ scope: ADAPTATION_SCOPES.global, key, value });
}

function stateRows(): number {
  return asNumber(getDb().prepare("SELECT COUNT(*) AS total FROM adaptation_state").get()?.total);
}

describe("resetAdaptation", () => {
  it("changes nothing on a fresh database", () => {
    expect(resetAdaptation()).toEqual([]);
    expect(readAdaptationParams()).toEqual(INITIAL);
    expect(listAdaptationEvents()).toEqual([]);
  });

  it("deletes the stored rows, restores the initial values and logs every move", () => {
    write(ADAPTATION_KEYS.abilityStart, 1);
    write(ADAPTATION_KEYS.stepUp, 2);
    write(ADAPTATION_KEYS.difficultyBias, -1);

    const changes = resetAdaptation();

    expect(changes).toEqual([
      { scope: ADAPTATION_SCOPES.global, key: ADAPTATION_KEYS.abilityStart, before: 1, after: 2 },
      { scope: ADAPTATION_SCOPES.global, key: ADAPTATION_KEYS.stepUp, before: 2, after: 1 },
      {
        scope: ADAPTATION_SCOPES.global,
        key: ADAPTATION_KEYS.difficultyBias,
        before: -1,
        after: 0,
      },
    ]);
    expect(stateRows()).toBe(0);
    expect(readAdaptationParams()).toEqual(INITIAL);

    const events = listAdaptationEvents();
    expect(events).toHaveLength(3);
    expect(events[0]).toMatchObject({
      scope: ADAPTATION_SCOPES.global,
      key: ADAPTATION_KEYS.difficultyBias,
      before: -1,
      after: 0,
      reason: ADAPTATION_REASONS.manualReset,
      trigger: ADAPTATION_TRIGGERS.reset,
      payload: {},
    });
  });

  it("logs nothing for a parameter that was already at its initial value", () => {
    write(ADAPTATION_KEYS.abilityStart, 1);

    expect(resetAdaptation()).toHaveLength(1);
    expect(listAdaptationEvents().map((event) => event.key)).toEqual([
      ADAPTATION_KEYS.abilityStart,
    ]);
    expect(readAdaptationParams()).toEqual(INITIAL);
  });

  it("removes a stored initial value without logging it", () => {
    write(ADAPTATION_KEYS.difficultyBias, 0);

    expect(resetAdaptation()).toEqual([]);
    expect(stateRows()).toBe(0);
    expect(listAdaptationEvents()).toEqual([]);
  });

  it("keeps the earlier log rows and puts the reset on top", () => {
    saveAdaptationEvent({
      createdAt: "2026-01-01T00:00:00.000Z",
      scope: ADAPTATION_SCOPES.global,
      key: ADAPTATION_KEYS.difficultyBias,
      before: 0,
      after: -1,
      reason: ADAPTATION_REASONS.attemptAccuracy,
      trigger: ADAPTATION_TRIGGERS.player,
      payload: { attemptId: 7, accuracy: 0.35, attempts: 2 },
    });
    write(ADAPTATION_KEYS.difficultyBias, -1);

    resetAdaptation();

    const events = listAdaptationEvents();
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({
      reason: ADAPTATION_REASONS.manualReset,
      before: -1,
      after: 0,
    });
    expect(events[1]).toMatchObject({
      reason: ADAPTATION_REASONS.attemptAccuracy,
      payload: { attemptId: 7, accuracy: 0.35, attempts: 2 },
    });
  });

  it("leaves a parameter of another scope alone", () => {
    getDb()
      .prepare(
        "INSERT INTO adaptation_state (key, scope, value_json, updated_at) VALUES (?, ?, ?, ?)",
      )
      .run(
        ADAPTATION_KEYS.difficultyBias,
        "quiz",
        JSON.stringify(-1),
        "2026-12-23T00:00:00.000Z",
      );

    expect(resetAdaptation()).toEqual([]);
    expect(stateRows()).toBe(1);
    expect(readAdaptationParams()).toEqual(INITIAL);
  });
});
