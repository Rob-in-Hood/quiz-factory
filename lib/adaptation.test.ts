import { describe, expect, it } from "vitest";
import { loadAdaptation } from "./adaptation";
import { writeAdaptationValue } from "./adapt/state";
import {
  ADAPTATION_KEYS,
  ADAPTATION_REASONS,
  ADAPTATION_SCOPES,
  ADAPTATION_TRIGGERS,
} from "./consts";
import { saveAdaptationEvent } from "./db/adaptation-events";
import { useTestDatabase } from "./db/test-support";

useTestDatabase();

describe("loadAdaptation", () => {
  it("returns the defaults and an empty log on a fresh database", () => {
    expect(loadAdaptation()).toEqual({
      params: { abilityStart: 2, stepUp: 1, stepDown: -1, difficultyBias: 0 },
      events: [],
    });
  });

  it("returns the stored parameters together with the moves of the log", () => {
    writeAdaptationValue({
      scope: ADAPTATION_SCOPES.global,
      key: ADAPTATION_KEYS.difficultyBias,
      value: -1,
    });
    saveAdaptationEvent({
      createdAt: "2026-12-23T10:00:00.000Z",
      scope: ADAPTATION_SCOPES.global,
      key: ADAPTATION_KEYS.difficultyBias,
      before: 0,
      after: -1,
      reason: ADAPTATION_REASONS.attemptAccuracy,
      trigger: ADAPTATION_TRIGGERS.player,
      payload: { attemptId: 7, accuracy: 0.35, attempts: 2 },
    });

    const view = loadAdaptation();

    expect(view.params.difficultyBias).toBe(-1);
    expect(view.events).toHaveLength(1);
    expect(view.events[0]).toMatchObject({
      key: ADAPTATION_KEYS.difficultyBias,
      before: 0,
      after: -1,
    });
  });
});
