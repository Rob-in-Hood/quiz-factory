/** Reads and writes adaptation parameters in `adaptation_state`; a missing row keeps its default. */
import {
  ADAPTATION,
  ADAPTATION_KEYS,
  ADAPTATION_SCOPES,
  FACT_SECTIONS,
  QUESTION_MECHANICS,
  type AdaptationScope,
  type FactSection,
  type QuestionMechanic,
} from "../consts";
import { getDb } from "../db/client";
import { asText } from "../db/sql";
import type { AdaptationParams } from "./select";

/** Where a parameter lives, its default and the bounds it keeps. */
type ParamSpec = {
  scope: AdaptationScope;
  key: string;
  defaultValue: number;
  min?: number;
  max?: number;
};

/** The player loop keeps global parameters; the editor loop keeps mechanic and source weights. */
const PARAMS: readonly ParamSpec[] = [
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
  ...Object.values(QUESTION_MECHANICS).map((mechanic) =>
    weightSpec(ADAPTATION_SCOPES.mechanic, mechanic),
  ),
  ...Object.values(FACT_SECTIONS).map((section) =>
    weightSpec(ADAPTATION_SCOPES.source, section),
  ),
];

/** The player-loop parameters and the weights of the editor loop. */
export type AdaptationState = {
  params: AdaptationParams;
  mechanicWeights: Record<QuestionMechanic, number>;
  sourceWeights: Record<FactSection, number>;
};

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

export function readAdaptationParams(): AdaptationParams {
  return readAdaptationState().params;
}

/** Reads every parameter; a row that is not a known parameter is left alone. */
export function readAdaptationState(): AdaptationState {
  const stored = readStoredValues();

  return {
    params: {
      abilityStart: readValue(stored, ADAPTATION_SCOPES.global, ADAPTATION_KEYS.abilityStart),
      stepUp: readValue(stored, ADAPTATION_SCOPES.global, ADAPTATION_KEYS.stepUp),
      stepDown: readValue(stored, ADAPTATION_SCOPES.global, ADAPTATION_KEYS.stepDown),
      difficultyBias: readValue(stored, ADAPTATION_SCOPES.global, ADAPTATION_KEYS.difficultyBias),
    },
    mechanicWeights: {
      [QUESTION_MECHANICS.multipleChoice]: readValue(
        stored,
        ADAPTATION_SCOPES.mechanic,
        QUESTION_MECHANICS.multipleChoice,
      ),
      [QUESTION_MECHANICS.guessByImage]: readValue(
        stored,
        ADAPTATION_SCOPES.mechanic,
        QUESTION_MECHANICS.guessByImage,
      ),
      [QUESTION_MECHANICS.trueOrMyth]: readValue(
        stored,
        ADAPTATION_SCOPES.mechanic,
        QUESTION_MECHANICS.trueOrMyth,
      ),
    },
    sourceWeights: {
      [FACT_SECTIONS.lead]: readValue(stored, ADAPTATION_SCOPES.source, FACT_SECTIONS.lead),
      [FACT_SECTIONS.body]: readValue(stored, ADAPTATION_SCOPES.source, FACT_SECTIONS.body),
    },
  };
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

/** One stored value; rows outside the known parameters stay untouched. */
type StoredValue = { scope: string; key: string; value: number };

function readStoredValues(): StoredValue[] {
  const rows = getDb().prepare("SELECT scope, key, value_json FROM adaptation_state").all();

  const stored: StoredValue[] = [];
  for (const row of rows) {
    const scope = asText(row.scope);
    const key = asText(row.key);
    if (findSpec(scope, key) === undefined) continue;
    stored.push({
      scope,
      key,
      value: parseValue(asText(row.value_json), displayName(scope, key)),
    });
  }
  return stored;
}

function readValue(stored: readonly StoredValue[], scope: AdaptationScope, key: string): number {
  const spec = specOf(scope, key);
  const found = stored.find((entry) => entry.scope === scope && entry.key === key);
  return clamp(spec, found?.value ?? spec.defaultValue);
}

function weightSpec(scope: AdaptationScope, key: string): ParamSpec {
  return {
    scope,
    key,
    defaultValue: ADAPTATION.weightStart,
    min: ADAPTATION.weightMin,
    max: ADAPTATION.weightMax,
  };
}

function findSpec(scope: string, key: string): ParamSpec | undefined {
  return PARAMS.find((spec) => spec.scope === scope && spec.key === key);
}

function specOf(scope: string, key: string): ParamSpec {
  const spec = findSpec(scope, key);
  if (spec === undefined) {
    throw new TypeError(`Unknown adaptation parameter: ${displayName(scope, key)}`);
  }
  return spec;
}

function displayName(scope: string, key: string): string {
  return `${scope}/${key}`;
}

function clamp(spec: ParamSpec, value: number): number {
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
