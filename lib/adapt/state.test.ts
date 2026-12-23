import { describe, expect, it } from "vitest";
import { ADAPTATION_SCOPES, type AdaptationScope } from "../consts";
import { getDb } from "../db/client";
import { useTestDatabase } from "../db/test-support";
import { readAdaptationParams } from "./state";

useTestDatabase();

function store(key: string, value: unknown, scope: AdaptationScope = ADAPTATION_SCOPES.global): void {
  getDb()
    .prepare("INSERT INTO adaptation_state (key, scope, value_json, updated_at) VALUES (?, ?, ?, ?)")
    .run(key, scope, JSON.stringify(value), "2026-12-23T00:00:00.000Z");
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
    store("difficulty_bias", -1, ADAPTATION_SCOPES.mechanic);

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
