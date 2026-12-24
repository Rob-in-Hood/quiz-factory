import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { CACHE_DIR } from "../consts";

const ENTRY_VERSION = 1;
const FILE_NAME_LENGTH = 32;

type CacheEntry = {
  version: number;
  key: string;
  storedAt: string;
  body: unknown;
};

export function cacheDir(): string {
  return resolve(process.cwd(), CACHE_DIR);
}

/**
 * Отсутствующая, просроченная, повреждённая или устаревшая запись — это промах. Любой другой
 * сбой файловой системы выбрасывается наружу, чтобы поломка каталога кэша была видна, а не скрыта.
 */
export function readCache(key: string, ttlMs: number): unknown {
  let entry: CacheEntry;
  try {
    entry = JSON.parse(readFileSync(cacheFile(key), "utf8")) as CacheEntry;
  } catch (error) {
    if (isMissingFile(error) || error instanceof SyntaxError) return undefined;
    throw error;
  }

  if (entry.version !== ENTRY_VERSION || entry.key !== key) return undefined;

  const storedAt = Date.parse(entry.storedAt);
  if (!Number.isFinite(storedAt) || Date.now() - storedAt > ttlMs) return undefined;

  return entry.body;
}

export function writeCache(key: string, body: unknown): void {
  const entry: CacheEntry = {
    version: ENTRY_VERSION,
    key,
    storedAt: new Date().toISOString(),
    body,
  };

  mkdirSync(cacheDir(), { recursive: true });
  writeFileSync(cacheFile(key), JSON.stringify(entry));
}

function cacheFile(key: string): string {
  const name = createHash("sha256").update(key).digest("hex").slice(0, FILE_NAME_LENGTH);
  return join(cacheDir(), `${name}.json`);
}

function isMissingFile(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | null)?.code === "ENOENT";
}
