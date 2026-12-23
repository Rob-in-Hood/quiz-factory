import { describe, expect, it } from "vitest";
import { ADAPTATION_SCOPES } from "../consts";
import { getDb } from "../db/client";
import { asNumber, asText } from "../db/sql";
import { useTestDatabase } from "../db/test-support";
import { readAdaptationParams, writeAdaptationValue } from "./state";

useTestDatabase();

function store(key: string, value: unknown, scope: string = ADAPTATION_SCOPES.global): void {
  getDb()
    .prepare("INSERT INTO adaptation_state (key, scope, value_json, updated_at) VALUES (?, ?, ?, ?)")
    .run(key, scope, JSON.stringify(value), "2026-12-23T00:00:00.000Z");
}

function readRow(scope: string, key: string): { value: unknown; updatedAt: string } | undefined {
  const row = getDb()
    .prepare("SELECT value_json, updated_at FROM adaptation_state WHERE scope = ? AND key = ?")
    .get(scope, key);
  if (!row) return undefined;

  return { value: JSON.parse(asText(row.value_json)), updatedAt: asText(row.updated_at) };
}

function countRows(): number {
  return asNumber(getDb().prepare("SELECT COUNT(*) AS total FROM adaptation_state").get()?.total);
}

describe("readAdaptationParams", () => {
  it("falls back to the defaults when adaptation_state is empty", () => {
    expect(readAdaptationParams()).toEqual({
      abilityStart: 2,
      stepUp: 1,
      stepDown: -1,
      difficultyBias: 0,
    });
  });

  it("reads the stored global values", () => {
    store("ability_start", 1);
    store("step_up", 2);
    store("step_down", -2);
    store("difficulty_bias", 0.5);

    expect(readAdaptationParams()).toEqual({
      abilityStart: 1,
      stepUp: 2,
      stepDown: -2,
      difficultyBias: 0.5,
    });
  });

  it("ignores parameters of another scope", () => {
    store("difficulty_bias", -1, "quiz");

    expect(readAdaptationParams().difficultyBias).toBe(0);
  });

  it("rejects a stored value that is not a number", () => {
    store("ability_start", "два");

    expect(() => readAdaptationParams()).toThrow(/ability_start/);
  });

  it("rejects a stored value that is not JSON", () => {
    getDb()
      .prepare("INSERT INTO adaptation_state (key, scope, value_json, updated_at) VALUES (?, ?, ?, ?)")
      .run("step_up", ADAPTATION_SCOPES.global, "{oops", "2026-12-23T00:00:00.000Z");

    expect(() => readAdaptationParams()).toThrow(/step_up/);
  });
});

describe("writeAdaptationValue", () => {
  it("inserts a parameter and reports the default it replaced", () => {
    const change = writeAdaptationValue({
      scope: ADAPTATION_SCOPES.global,
      key: "difficulty_bias",
      value: -1,
      updatedAt: "2026-12-23T10:00:00.000Z",
    });

    expect(change).toEqual({ scope: "global", key: "difficulty_bias", before: 0, after: -1 });
    expect(readRow(ADAPTATION_SCOPES.global, "difficulty_bias")).toEqual({
      value: -1,
      updatedAt: "2026-12-23T10:00:00.000Z",
    });
    expect(readAdaptationParams().difficultyBias).toBe(-1);
  });

  it("updates the same row on a second write and returns the stored value as before", () => {
    writeAdaptationValue({
      scope: ADAPTATION_SCOPES.global,
      key: "difficulty_bias",
      value: -1,
      updatedAt: "2026-12-23T10:00:00.000Z",
    });
    const change = writeAdaptationValue({
      scope: ADAPTATION_SCOPES.global,
      key: "difficulty_bias",
      value: 1,
      updatedAt: "2026-12-23T10:05:00.000Z",
    });

    expect(change.before).toBe(-1);
    expect(change.after).toBe(1);
    expect(countRows()).toBe(1);
    expect(readRow(ADAPTATION_SCOPES.global, "difficulty_bias")?.updatedAt).toBe(
      "2026-12-23T10:05:00.000Z",
    );
  });

  it("clamps the value to its bounds before storing it", () => {
    expect(
      writeAdaptationValue({ scope: ADAPTATION_SCOPES.global, key: "ability_start", value: 7 })
        .after,
    ).toBe(3);
    expect(
      writeAdaptationValue({ scope: ADAPTATION_SCOPES.global, key: "ability_start", value: 0 })
        .after,
    ).toBe(1);
    expect(
      writeAdaptationValue({ scope: ADAPTATION_SCOPES.global, key: "difficulty_bias", value: -9 })
        .after,
    ).toBe(-1);

    expect(readAdaptationParams().abilityStart).toBe(1);
    expect(readAdaptationParams().difficultyBias).toBe(-1);
  });

  it("stores step_up without a bound", () => {
    expect(
      writeAdaptationValue({ scope: ADAPTATION_SCOPES.global, key: "step_up", value: 2 }).after,
    ).toBe(2);
  });

  it("refuses an unknown parameter", () => {
    expect(() =>
      writeAdaptationValue({
        scope: ADAPTATION_SCOPES.global,
        key: "weight.mechanic.multiple_choice",
        value: 1,
      }),
    ).toThrow(/weight\.mechanic/);
    expect(() =>
      writeAdaptationValue({
        scope: ADAPTATION_SCOPES.global,
        key: "ability_start_extra",
        value: 1,
      }),
    ).toThrow(/ability_start_extra/);
  });

  it("refuses a value that is not a finite number", () => {
    expect(() =>
      writeAdaptationValue({ scope: ADAPTATION_SCOPES.global, key: "step_up", value: Number.NaN }),
    ).toThrow(/step_up/);
    expect(() =>
      writeAdaptationValue({
        scope: ADAPTATION_SCOPES.global,
        key: "step_up",
        value: Number.POSITIVE_INFINITY,
      }),
    ).toThrow(/step_up/);
  });
});
