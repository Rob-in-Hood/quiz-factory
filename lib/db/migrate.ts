import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { DatabaseSync } from "node:sqlite";

const MIGRATIONS_DIR = join("lib", "db", "migrations");

/** `001-initial-schema.sql`: the number is the version the step produces. */
const FILE_NAME = /^(\d{3})-([a-z0-9]+(?:-[a-z0-9]+)*)\.sql$/;

export type MigrationStep = {
  /** What `PRAGMA user_version` reports after this step ran. */
  version: number;
  file: string;
  sql: string;
};

export function migrationsDir(): string {
  return resolve(process.cwd(), MIGRATIONS_DIR);
}

/** Steps in order; numbers must cover 1..N, so the version is the number of files. */
export function listMigrations(dir: string = migrationsDir()): MigrationStep[] {
  let files: string[];

  try {
    files = readdirSync(dir);
  } catch {
    throw new Error(
      `Cannot read the migrations at ${dir}. ` +
        "Run the app from the repository root — the directory that holds package.json.",
    );
  }

  const steps = files
    .filter((file) => file.endsWith(".sql"))
    .map((file) => {
      const match = FILE_NAME.exec(file);
      if (!match) {
        throw new Error(`Migration "${file}" must be named NNN-name.sql`);
      }
      return {
        version: Number(match[1]),
        file,
        sql: readFileSync(join(dir, file), "utf8"),
      };
    })
    .sort((left, right) => left.version - right.version);

  steps.forEach((step, index) => {
    if (step.version !== index + 1) {
      throw new Error(
        `Migration "${step.file}" should be step ${index + 1}: versions must run 1..N without gaps.`,
      );
    }
  });

  return steps;
}

/** The version of a fully migrated database. */
export function schemaVersion(): number {
  return listMigrations().length;
}

export function readSchemaVersion(db: DatabaseSync): number {
  const row = db.prepare("PRAGMA user_version").get();
  return Number(row?.user_version ?? 0);
}

/** Applies the missing steps; one transaction per step, so a failure keeps the old version. */
export function migrate(db: DatabaseSync, dir?: string): number[] {
  const current = readSchemaVersion(db);
  const applied: number[] = [];

  for (const step of listMigrations(dir)) {
    if (step.version <= current) continue;

    db.exec("BEGIN");
    try {
      db.exec(step.sql);
      db.exec(`PRAGMA user_version = ${step.version}`);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw new Error(`Migration ${step.file} failed: ${errorMessage(error)}`, { cause: error });
    }

    applied.push(step.version);
  }

  return applied;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
