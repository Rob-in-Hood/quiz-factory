import { describe, expect, it } from "vitest";
import {
  ADAPTATION_SCOPES,
  FACT_SECTIONS,
  QUESTION_MECHANICS,
  type AdaptationScope,
} from "../consts";
import { getDb } from "../db/client";
import { asNumber, asText } from "../db/sql";
import { useTestDatabase } from "../db/test-support";
import { readAdaptationParams, readAdaptationState, writeAdaptationValue } from "./state";

useTestDatabase();

function store(key: string, value: unknown, scope: AdaptationScope = ADAPTATION_SCOPES.global): void {
  getDb()
    .prepare("INSERT INTO adaptation_state (key, scope, value_json, updated_at) VALUES (?, ?, ?, ?)")
    .run(key, scope, JSON.stringify(value), "2026-12-23T00:00:00.000Z");
}

function readRow(
  scope: AdaptationScope,
  key: string,
): { value: unknown; updatedAt: string } | undefined {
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

describe("readAdaptationState", () => {
  it("starts every weight at 1.0 when adaptation_state is empty", () => {
    expect(readAdaptationState()).toEqual({
      params: { abilityStart: 2, stepUp: 1, stepDown: -1, difficultyBias: 0 },
      mechanicWeights: { multiple_choice: 1, guess_by_image: 1, true_or_myth: 1 },
      sourceWeights: { lead: 1, body: 1 },
    });
  });

  it("reads stored mechanic and source weights", () => {
    store(QUESTION_MECHANICS.multipleChoice, 0.9, ADAPTATION_SCOPES.mechanic);
    store(QUESTION_MECHANICS.guessByImage, 0.8, ADAPTATION_SCOPES.mechanic);
    store(QUESTION_MECHANICS.trueOrMyth, 1.05, ADAPTATION_SCOPES.mechanic);
    store(FACT_SECTIONS.lead, 0.85, ADAPTATION_SCOPES.source);
    store(FACT_SECTIONS.body, 1.1, ADAPTATION_SCOPES.source);

    const state = readAdaptationState();
    expect(state.mechanicWeights).toEqual({
      multiple_choice: 0.9,
      guess_by_image: 0.8,
      true_or_myth: 1.05,
    });
    expect(state.sourceWeights).toEqual({ lead: 0.85, body: 1.1 });
  });

  it("clamps stored values to their bounds", () => {
    store("ability_start", 9);
    store("difficulty_bias", -4);
    store(QUESTION_MECHANICS.trueOrMyth, 5, ADAPTATION_SCOPES.mechanic);
    store(FACT_SECTIONS.body, 0.1, ADAPTATION_SCOPES.source);

    const state = readAdaptationState();
    expect(state.params.abilityStart).toBe(3);
    expect(state.params.difficultyBias).toBe(-1);
    expect(state.mechanicWeights.true_or_myth).toBe(2);
    expect(state.sourceWeights.body).toBe(0.3);
  });

  it("ignores a row that is not a known parameter", () => {
    store("weight.mechanic.multiple_choice", 0.5);

    expect(readAdaptationState().mechanicWeights.multiple_choice).toBe(1);
  });
});

describe("writeAdaptationValue", () => {
  it("inserts a parameter and reports the default it replaced", () => {
    const change = writeAdaptationValue({
      scope: ADAPTATION_SCOPES.mechanic,
      key: QUESTION_MECHANICS.guessByImage,
      value: 0.9,
      updatedAt: "2026-12-23T10:00:00.000Z",
    });

    expect(change).toEqual({
      scope: "mechanic",
      key: "guess_by_image",
      before: 1,
      after: 0.9,
    });
    expect(readRow(ADAPTATION_SCOPES.mechanic, QUESTION_MECHANICS.guessByImage)).toEqual({
      value: 0.9,
      updatedAt: "2026-12-23T10:00:00.000Z",
    });
    expect(readAdaptationState().mechanicWeights.guess_by_image).toBe(0.9);
  });

  it("updates the same row on a second write and returns the stored value as before", () => {
    writeAdaptationValue({
      scope: ADAPTATION_SCOPES.source,
      key: FACT_SECTIONS.lead,
      value: 0.85,
      updatedAt: "2026-12-23T10:00:00.000Z",
    });
    const change = writeAdaptationValue({
      scope: ADAPTATION_SCOPES.source,
      key: FACT_SECTIONS.lead,
      value: 0.72,
      updatedAt: "2026-12-23T10:05:00.000Z",
    });

    expect(change.before).toBe(0.85);
    expect(change.after).toBe(0.72);
    expect(countRows()).toBe(1);
    expect(readRow(ADAPTATION_SCOPES.source, FACT_SECTIONS.lead)?.updatedAt).toBe(
      "2026-12-23T10:05:00.000Z",
    );
  });

  it("clamps the value to its bounds before storing it", () => {
    expect(
      writeAdaptationValue({ scope: ADAPTATION_SCOPES.global, key: "ability_start", value: 7 }).after,
    ).toBe(3);
    expect(
      writeAdaptationValue({ scope: ADAPTATION_SCOPES.global, key: "ability_start", value: 0 }).after,
    ).toBe(1);
    expect(
      writeAdaptationValue({ scope: ADAPTATION_SCOPES.global, key: "difficulty_bias", value: -9 })
        .after,
    ).toBe(-1);
    expect(
      writeAdaptationValue({ scope: ADAPTATION_SCOPES.source, key: "body", value: 0.01 }).after,
    ).toBe(0.3);
    expect(
      writeAdaptationValue({ scope: ADAPTATION_SCOPES.mechanic, key: "true_or_myth", value: 9 })
        .after,
    ).toBe(2);

    expect(readAdaptationState().params.abilityStart).toBe(1);
    expect(readAdaptationState().sourceWeights.body).toBe(0.3);
    expect(readAdaptationState().mechanicWeights.true_or_myth).toBe(2);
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
      writeAdaptationValue({ scope: ADAPTATION_SCOPES.quiz, key: "ability_start", value: 1 }),
    ).toThrow(/quiz\/ability_start/);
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

