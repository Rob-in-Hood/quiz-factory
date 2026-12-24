import { describe, expect, it } from "vitest";
import {
  ADAPTATION_KEYS,
  ADAPTATION_REASONS,
  ADAPTATION_SCOPES,
  ADAPTATION_TRIGGERS,
} from "../consts";
import { saveAttempt } from "../db/attempts";
import { getDb } from "../db/client";
import { asText } from "../db/sql";
import { seedQuiz, useTestDatabase } from "../db/test-support";
import { signalAttemptAccuracy } from "./signals";
import { readAdaptationParams, writeAdaptationValue } from "./state";

useTestDatabase();

type EventRow = {
  scope: string;
  key: string;
  before: unknown;
  after: unknown;
  reason: string;
  trigger: string;
  payload: Record<string, unknown>;
};

function events(): EventRow[] {
  return getDb()
    .prepare(
      "SELECT scope, key, before, after, reason, trigger, payload_json FROM adaptation_events ORDER BY id",
    )
    .all()
    .map((row) => ({
      scope: asText(row.scope),
      key: asText(row.key),
      before: JSON.parse(asText(row.before)),
      after: JSON.parse(asText(row.after)),
      reason: asText(row.reason),
      trigger: asText(row.trigger),
      payload: JSON.parse(asText(row.payload_json)) as Record<string, unknown>,
    }));
}

function saveAccuracy(quizId: number, accuracy: number, startedAt: string): number {
  return saveAttempt({
    quizId,
    startedAt,
    finishedAt: startedAt,
    score: accuracy,
    total: 1,
    accuracy,
    finalDifficulty: 2,
    answers: [],
  }).id;
}

describe("signalAttemptAccuracy", () => {
  it("writes nothing while no attempt is stored", () => {
    seedQuiz(1);

    expect(signalAttemptAccuracy()).toBeNull();
    expect(readAdaptationParams().difficultyBias).toBe(0);
    expect(events()).toEqual([]);
  });

  it("sets the bias to -1 when the average accuracy is below 40%", () => {
    const { quiz } = seedQuiz(1);
    saveAccuracy(quiz.id, 0.2, "2026-12-23T10:00:00.000Z");
    const latestId = saveAccuracy(quiz.id, 0.5, "2026-12-23T10:01:00.000Z");

    const change = signalAttemptAccuracy();

    expect(change).toEqual({
      scope: ADAPTATION_SCOPES.global,
      key: ADAPTATION_KEYS.difficultyBias,
      before: 0,
      after: -1,
    });
    expect(readAdaptationParams().difficultyBias).toBe(-1);
    const [event] = events();
    expect(event).toMatchObject({
      scope: "global",
      key: "difficulty_bias",
      before: 0,
      after: -1,
      reason: ADAPTATION_REASONS.attemptAccuracy,
      trigger: ADAPTATION_TRIGGERS.player,
      payload: { attemptId: latestId, attempts: 2 },
    });
    expect(event.payload.accuracy).toBeCloseTo(0.35);
  });

  it("sets the bias to +1 above 80% and returns it to 0 between the bounds", () => {
    const { quiz } = seedQuiz(1);
    saveAccuracy(quiz.id, 0.9, "2026-12-23T10:00:00.000Z");

    expect(signalAttemptAccuracy()?.after).toBe(1);
    expect(readAdaptationParams().difficultyBias).toBe(1);

    writeAdaptationValue({
      scope: ADAPTATION_SCOPES.global,
      key: ADAPTATION_KEYS.difficultyBias,
      value: -1,
    });
    saveAccuracy(quiz.id, 0.1, "2026-12-23T10:01:00.000Z");

    // Среднее от 0,9 и 0,1 — 0,5: между границами, поэтому смещение возвращается к нулю.
    expect(signalAttemptAccuracy()).toMatchObject({ before: -1, after: 0 });
    expect(readAdaptationParams().difficultyBias).toBe(0);
  });

  it("leaves the bias at 0 when the average sits on 40%", () => {
    const { quiz } = seedQuiz(1);
    saveAccuracy(quiz.id, 0.4, "2026-12-23T10:00:00.000Z");

    expect(signalAttemptAccuracy()).toBeNull();
    expect(events()).toEqual([]);
  });

  it("leaves the bias at 0 when the average sits on 80%", () => {
    const { quiz } = seedQuiz(1);
    saveAccuracy(quiz.id, 0.8, "2026-12-23T10:00:00.000Z");

    expect(signalAttemptAccuracy()).toBeNull();
    expect(events()).toEqual([]);
  });

  it("logs nothing when the recalculated bias equals the stored one", () => {
    const { quiz } = seedQuiz(1);
    saveAccuracy(quiz.id, 0.9, "2026-12-23T10:00:00.000Z");
    signalAttemptAccuracy();

    saveAccuracy(quiz.id, 1, "2026-12-23T10:01:00.000Z");

    expect(signalAttemptAccuracy()).toBeNull();
    expect(events()).toHaveLength(1);
  });
});
