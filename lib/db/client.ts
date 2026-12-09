import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

const DEFAULT_DB_PATH = join("data", "quiz-factory.db");
const SCHEMA_PATH = join("lib", "db", "schema.sql");

let instance: DatabaseSync | undefined;

export function resolveDbPath(file: string = DEFAULT_DB_PATH): string {
  return file === ":memory:" ? file : resolve(process.cwd(), file);
}

export function openDatabase(file: string = DEFAULT_DB_PATH): DatabaseSync {
  const dbPath = resolveDbPath(file);
  if (dbPath !== ":memory:") {
    mkdirSync(dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath, {
    enableForeignKeyConstraints: true,
    timeout: 5_000,
  });
  db.exec("PRAGMA journal_mode = WAL");
  db.exec(readFileSync(resolve(process.cwd(), SCHEMA_PATH), "utf8"));
  return db;
}

export function getDb(): DatabaseSync {
  instance ??= openDatabase();
  return instance;
}

export function closeDb(): void {
  instance?.close();
  instance = undefined;
}
