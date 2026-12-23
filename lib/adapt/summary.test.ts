import { describe, expect, it } from "vitest";
import type { AdaptationParams } from "./select";
import { EFFECT_DIRECTIONS, targetEffect } from "./summary";

const PARAMS: AdaptationParams = {
  abilityStart: 2,
  stepUp: 1,
  stepDown: -1,
  difficultyBias: 0,
};

describe("targetEffect", () => {
  it("keeps the target on the ability start while the bias is zero", () => {
    expect(targetEffect(PARAMS)).toEqual({
      target: 2,
      start: 2,
      direction: EFFECT_DIRECTIONS.same,
    });
  });

  it("lowers the target by a negative bias", () => {
    expect(targetEffect({ ...PARAMS, difficultyBias: -1 })).toEqual({
      target: 1,
      start: 2,
      direction: EFFECT_DIRECTIONS.lowered,
    });
  });

  it("raises the target by a positive bias", () => {
    expect(targetEffect({ ...PARAMS, difficultyBias: 1 })).toEqual({
      target: 3,
      start: 2,
      direction: EFFECT_DIRECTIONS.raised,
    });
  });

  it("reads the target from the stored ability start, not from the default", () => {
    expect(targetEffect({ ...PARAMS, abilityStart: 1 })).toEqual({
      target: 1,
      start: 1,
      direction: EFFECT_DIRECTIONS.same,
    });
  });

  it("keeps the target inside 1..3, so a clamped target counts as the start", () => {
    expect(targetEffect({ ...PARAMS, abilityStart: 1, difficultyBias: -1 })).toEqual({
      target: 1,
      start: 1,
      direction: EFFECT_DIRECTIONS.same,
    });
    expect(targetEffect({ ...PARAMS, abilityStart: 3, difficultyBias: 1 })).toEqual({
      target: 3,
      start: 3,
      direction: EFFECT_DIRECTIONS.same,
    });
  });

  it("keeps a fractional bias, so half a step still moves the target", () => {
    expect(targetEffect({ ...PARAMS, abilityStart: 1, difficultyBias: 0.5 })).toEqual({
      target: 1.5,
      start: 1,
      direction: EFFECT_DIRECTIONS.raised,
    });
  });
});
