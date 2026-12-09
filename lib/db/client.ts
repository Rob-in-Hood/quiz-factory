import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

const DEFAULT_DB_PATH = join("data", "quiz-factory.db");
const SCHEMA_FILE = join("lib", "db", "schema.sql");
const IN_MEMORY_DB = ":memory:";

/**
 * Bump together with `lib/db/schema.sql`. A database created by another version
 * is not migrated: the app stops and asks for `pnpm reset` instead of drifting.
 */
export const SCHEMA_VERSION = 1;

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
    applySchema(db, dbPath);
  } catch (error) {
    db.close();
    throw error;
  }
  return db;
}

function applySchema(db: DatabaseSync, dbPath: string): void {
  const version = readSchemaVersion(db);
  if (version === SCHEMA_VERSION) return;

  if (hasTables(db)) {
    throw new Error(
      `The database at ${dbPath} has schema version ${version}, this build expects ${SCHEMA_VERSION}. ` +
        'Run "pnpm reset" to recreate it; data/fixtures/ is left untouched.',
    );
  }

  db.exec(readSchema());
  db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
}

function readSchemaVersion(db: DatabaseSync): number {
  const row = db.prepare("PRAGMA user_version").get();
  return Number(row?.user_version ?? 0);
}

function hasTables(db: DatabaseSync): boolean {
  const row = db
    .prepare(
      "SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
    )
    .get();
  return Number(row?.count ?? 0) > 0;
}

function readSchema(): string {
  const schemaPath = resolve(projectRoot(), SCHEMA_FILE);
  try {
    return readFileSync(schemaPath, "utf8");
  } catch {
    throw new Error(
      `Cannot read the database schema at ${schemaPath}. ` +
        "Run the app from the repository root — the directory that holds package.json.",
    );
  }
}

export function getDb(): DatabaseSync {
  instance ??= openDatabase();
  return instance;
}

export function closeDb(): void {
  instance?.close();
  instance = undefined;
}
