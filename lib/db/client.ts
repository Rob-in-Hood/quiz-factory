import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { migrate, readSchemaVersion, schemaVersion } from "./migrate";

const DEFAULT_DB_PATH = join("data", "quiz-factory.db");
const IN_MEMORY_DB = ":memory:";

let instance: DatabaseSync | undefined;

export function projectRoot(): string {
  return resolve(process.cwd());
}

export function resolveDbPath(file: string = DEFAULT_DB_PATH): string {
  return file === IN_MEMORY_DB ? file : resolve(projectRoot(), file);
}

export function openDatabase(file: string = DEFAULT_DB_PATH): DatabaseSync {
  const dbPath = resolveDbPath(file);
  if (dbPath !== IN_MEMORY_DB) {
    mkdirSync(dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath, {
    enableForeignKeyConstraints: true,
    timeout: 5_000,
  });
  try {
    db.exec("PRAGMA journal_mode = WAL");
    applyMigrations(db, dbPath);
  } catch (error) {
    db.close();
    throw error;
  }
  return db;
}

function applyMigrations(db: DatabaseSync, dbPath: string): void {
  const version = readSchemaVersion(db);
  const latest = schemaVersion();
  if (version === latest) return;

  // Tables without a version marker were not created by these migrations.
  if (version === 0 && hasTables(db)) {
    throw new Error(
      `The database at ${dbPath} holds tables but no schema version. ` +
        'Run "pnpm reset" to recreate it; data/fixtures/ is left untouched.',
    );
  }

  if (version > latest) {
    throw new Error(
      `The database at ${dbPath} has schema version ${version}, this build knows ${latest}. ` +
        'Use the build that created it, or run "pnpm reset" to recreate the database.',
    );
  }

  console.log(`[db] applied migrations ${migrate(db).join(", ")}`);
}

function hasTables(db: DatabaseSync): boolean {
  const row = db
    .prepare(
      "SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
    )
    .get();
  return Number(row?.count ?? 0) > 0;
}

export function getDb(): DatabaseSync {
  instance ??= openDatabase();
  return instance;
}

/** Points the repository at another connection; tests pass an in-memory database. */
export function useDatabase(db: DatabaseSync): void {
  instance = db;
}

export function closeDb(): void {
  instance?.close();
  instance = undefined;
}
