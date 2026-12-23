/** Reads the player-loop parameters from `adaptation_state`; a missing row keeps the default. */
import { ADAPTATION, ADAPTATION_KEYS, ADAPTATION_SCOPES } from "../consts";
import { getDb } from "../db/client";
import { asText } from "../db/sql";
import type { AdaptationParams } from "./select";

export function readAdaptationParams(): AdaptationParams {
  const stored = readGlobalValues();

  return {
    abilityStart: stored.get(ADAPTATION_KEYS.abilityStart) ?? ADAPTATION.abilityStart,
    stepUp: stored.get(ADAPTATION_KEYS.stepUp) ?? ADAPTATION.stepUp,
    stepDown: stored.get(ADAPTATION_KEYS.stepDown) ?? ADAPTATION.stepDown,
    difficultyBias: stored.get(ADAPTATION_KEYS.difficultyBias) ?? ADAPTATION.difficultyBias,
  };
}

/** The global scope holds the parameters that apply to every quiz. */
function readGlobalValues(): Map<string, number> {
  const rows = getDb()
    .prepare("SELECT key, value_json FROM adaptation_state WHERE scope = ?")
    .all(ADAPTATION_SCOPES.global);

  return new Map(
    rows.map((row) => {
      const key = asText(row.key);
      return [key, parseValue(asText(row.value_json), key)];
    }),
  );
}

/** A stored parameter is a JSON number; anything else means the row was written wrong. */
function parseValue(json: string, key: string): number {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch (error) {
    throw new TypeError(`Adaptation value for ${key} is not JSON: ${json}`, { cause: error });
  }

  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new TypeError(`Adaptation value for ${key} is not a number: ${json}`);
  }
  return value;
}
