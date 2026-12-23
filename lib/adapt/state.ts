/** Reads and writes adaptation parameters in `adaptation_state`; a missing row keeps its default. */
import { ADAPTATION, ADAPTATION_KEYS, ADAPTATION_SCOPES, type AdaptationScope } from "../consts";
import { getDb } from "../db/client";
import { asText } from "../db/sql";
import type { AdaptationParams } from "./select";

/** Where a parameter lives, its default and the bounds it keeps. */
export type AdaptationParamSpec = {
  scope: AdaptationScope;
  key: string;
  defaultValue: number;
  min?: number;
  max?: number;
};

/** The player loop keeps every adaptation parameter. */
export const ADAPTATION_PARAMS: readonly AdaptationParamSpec[] = [
  {
    scope: ADAPTATION_SCOPES.global,
    key: ADAPTATION_KEYS.abilityStart,
    defaultValue: ADAPTATION.abilityStart,
    min: ADAPTATION.levelMin,
    max: ADAPTATION.levelMax,
  },
  {
    scope: ADAPTATION_SCOPES.global,
    key: ADAPTATION_KEYS.stepUp,
    defaultValue: ADAPTATION.stepUp,
  },
  {
    scope: ADAPTATION_SCOPES.global,
    key: ADAPTATION_KEYS.stepDown,
    defaultValue: ADAPTATION.stepDown,
  },
  {
    scope: ADAPTATION_SCOPES.global,
    key: ADAPTATION_KEYS.difficultyBias,
    defaultValue: ADAPTATION.difficultyBias,
    min: ADAPTATION.difficultyBiasMin,
    max: ADAPTATION.difficultyBiasMax,
  },
];

/** A written parameter with the values before and after. */
export type AdaptationChange = {
  scope: AdaptationScope;
  key: string;
  before: number;
  after: number;
};

/** One value to write; a value outside the bounds is clamped before it is stored. */
export type AdaptationWrite = {
  scope: AdaptationScope;
  key: string;
  value: number;
  /** Defaults to the current time. */
  updatedAt?: string;
};

/** Reads every parameter; a row that is not a known parameter is left alone. */
export function readAdaptationParams(): AdaptationParams {
  return {
    abilityStart: readAdaptationValue(ADAPTATION_SCOPES.global, ADAPTATION_KEYS.abilityStart),
    stepUp: readAdaptationValue(ADAPTATION_SCOPES.global, ADAPTATION_KEYS.stepUp),
    stepDown: readAdaptationValue(ADAPTATION_SCOPES.global, ADAPTATION_KEYS.stepDown),
    difficultyBias: readAdaptationValue(ADAPTATION_SCOPES.global, ADAPTATION_KEYS.difficultyBias),
  };
}

/** One parameter's effective value: the stored one clamped to its bounds, or its initial value. */
export function readAdaptationValue(scope: AdaptationScope, key: string): number {
  const spec = specOf(scope, key);
  const row = getDb()
    .prepare("SELECT value_json FROM adaptation_state WHERE scope = ? AND key = ?")
    .get(spec.scope, spec.key);
  if (row === undefined) return spec.defaultValue;

  return clamp(spec, parseValue(asText(row.value_json), displayName(spec.scope, spec.key)));
}

/** Writes one parameter, clamped to its bounds, and reports the effective values before and after. */
export function writeAdaptationValue(input: AdaptationWrite): AdaptationChange {
  const spec = specOf(input.scope, input.key);
  const name = displayName(spec.scope, spec.key);
  if (!Number.isFinite(input.value)) {
    throw new TypeError(`Adaptation value for ${name} is not a number`);
  }

  const db = getDb();
  const row = db
    .prepare("SELECT value_json FROM adaptation_state WHERE scope = ? AND key = ?")
    .get(spec.scope, spec.key);
  const before =
    row === undefined ? spec.defaultValue : clamp(spec, parseValue(asText(row.value_json), name));
  const after = clamp(spec, input.value);

  db.prepare(
    `INSERT INTO adaptation_state (key, scope, value_json, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT (scope, key) DO UPDATE SET
       value_json = excluded.value_json,
       updated_at = excluded.updated_at`,
  ).run(spec.key, spec.scope, JSON.stringify(after), input.updatedAt ?? new Date().toISOString());

  return { scope: spec.scope, key: spec.key, before, after };
}

function findSpec(scope: string, key: string): AdaptationParamSpec | undefined {
  return ADAPTATION_PARAMS.find((spec) => spec.scope === scope && spec.key === key);
}

function specOf(scope: string, key: string): AdaptationParamSpec {
  const spec = findSpec(scope, key);
  if (spec === undefined) {
    throw new TypeError(`Unknown adaptation parameter: ${displayName(scope, key)}`);
  }
  return spec;
}

function displayName(scope: string, key: string): string {
  return `${scope}/${key}`;
}

function clamp(spec: AdaptationParamSpec, value: number): number {
  if (spec.min !== undefined && value < spec.min) return spec.min;
  if (spec.max !== undefined && value > spec.max) return spec.max;
  return value;
}

/** A stored parameter is a JSON number; anything else means the row was written wrong. */
function parseValue(json: string, name: string): number {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch (error) {
    throw new TypeError(`Adaptation value for ${name} is not JSON: ${json}`, { cause: error });
  }

  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new TypeError(`Adaptation value for ${name} is not a number: ${json}`);
  }
  return value;
}
