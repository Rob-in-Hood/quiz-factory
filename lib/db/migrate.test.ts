import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { openDatabase } from "./client";
import { listMigrations, migrate, readSchemaVersion, schemaVersion } from "./migrate";

const dirs: string[] = [];

function tempDb(): string {
  const dir = mkdtempSync(join(tmpdir(), "qf-migrate-"));
  dirs.push(dir);
  return join(dir, "test.db");
}

function migrationsDirWith(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "qf-migrations-"));
  dirs.push(dir);

  for (const [name, sql] of Object.entries(files)) writeFileSync(join(dir, name), sql);
  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function columnNames(db: DatabaseSync, table: string): string[] {
  return db
    .prepare(`PRAGMA table_info(${table})`)
    .all()
    .map((row) => String(row.name));
}

describe("migrations", () => {
  it("names every step with a gap-free number", () => {
    const versions = listMigrations().map((step) => step.version);

    expect(versions).toEqual(versions.map((_, index) => index + 1));
    expect(schemaVersion()).toBe(versions.length);
  });

  it("brings a fresh database to the current version", () => {
    const db = openDatabase(tempDb());

    expect(readSchemaVersion(db)).toBe(schemaVersion());
    expect(columnNames(db, "topics")).toEqual(
      expect.arrayContaining(["has_baseline", "daily_json", "lead_media_json"]),
    );
    expect(columnNames(db, "topics")).not.toContain("popularity");
    expect(columnNames(db, "topic_media")).toContain("position");
    db.close();
  });

  it("migrates the previous version in place and keeps its rows", () => {
    const file = tempDb();
    const previous = openDatabase(file);
    previous.exec("ALTER TABLE topics DROP COLUMN has_baseline");
    previous.exec("ALTER TABLE topics DROP COLUMN daily_json");
    previous.exec("ALTER TABLE topics DROP COLUMN lead_media_json");
    // Шаг 5 добавляет место в галерее, которого не было в версии 1.
    previous.exec("ALTER TABLE topic_media DROP COLUMN position");
    // Шаг 4 удаляет их, поэтому фикстура должна вернуть их обратно, чтобы выглядеть как версия 1.
    previous.exec("ALTER TABLE topics ADD COLUMN popularity REAL NOT NULL DEFAULT 0");
    previous.exec("ALTER TABLE topics ADD COLUMN breakdown_json TEXT NOT NULL DEFAULT '{}'");
    // Схема версии 1 индексировала счёт, поэтому шаг 4 должен удалить и этот индекс.
    previous.exec("CREATE INDEX idx_topics_popularity ON topics (popularity DESC)");
    previous.exec("PRAGMA user_version = 1");
    previous.exec(
      `INSERT INTO topics (title, wiki_title, project, fetched_at)
       VALUES ('Тема', 'Тема', 'ru.wikipedia', '2026-12-09T00:00:00.000Z')`,
    );
    previous.close();

    const db = openDatabase(file);
    const row = db
      .prepare("SELECT title, has_baseline, daily_json, lead_media_json FROM topics")
      .get();

    expect(readSchemaVersion(db)).toBe(schemaVersion());
    expect(columnNames(db, "topics")).toEqual(
      expect.arrayContaining(["has_baseline", "daily_json", "lead_media_json"]),
    );
    expect(row).toMatchObject({
      title: "Тема",
      has_baseline: 0,
      daily_json: "[]",
      lead_media_json: "null",
    });
    db.close();
  });

  it("stops on a database that holds tables but no version", () => {
    const file = tempDb();
    const foreign = new DatabaseSync(file);
    foreign.exec("CREATE TABLE something (id INTEGER PRIMARY KEY)");
    foreign.close();

    expect(() => openDatabase(file)).toThrow(/no schema version/);
  });

  it("stops when the database is newer than the code", () => {
    const file = tempDb();
    const db = openDatabase(file);
    db.exec(`PRAGMA user_version = ${schemaVersion() + 1}`);
    db.close();

    expect(() => openDatabase(file)).toThrow(/this build knows/);
  });

  it("refuses a gap in the numbering", () => {
    const dir = migrationsDirWith({
      "001-first.sql": "CREATE TABLE first (id INTEGER);",
      "003-third.sql": "CREATE TABLE third (id INTEGER);",
    });

    expect(() => listMigrations(dir)).toThrow(/step 2/);
  });

  it("refuses a file name without the version number", () => {
    const dir = migrationsDirWith({ "initial.sql": "CREATE TABLE first (id INTEGER);" });

    expect(() => listMigrations(dir)).toThrow(/NNN-name\.sql/);
  });

  it("rolls a failed step back and keeps the previous version", () => {
    const file = tempDb();
    const dir = migrationsDirWith({
      "001-first.sql": "CREATE TABLE first (id INTEGER);",
      "002-broken.sql": "CREATE TABLE broken (id INTEGER;",
    });
    const db = new DatabaseSync(file);

    expect(() => migrate(db, dir)).toThrow(/002-broken\.sql failed/);
    expect(readSchemaVersion(db)).toBe(1);
    expect(columnNames(db, "first")).toEqual(["id"]);
    expect(db.prepare("SELECT name FROM sqlite_master WHERE name = 'broken'").get()).toBeUndefined();
    db.close();
  });
});
