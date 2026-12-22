import { getDb } from "./client";
import { asText } from "./sql";

export function getSetting(key: string): string | undefined {
  const row = getDb().prepare("SELECT value FROM settings WHERE key = ?").get(key);
  return row ? asText(row.value) : undefined;
}

export function setSetting(key: string, value: string): void {
  getDb()
    .prepare(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    )
    .run(key, value);
}

export function listSettings(): Record<string, string> {
  const rows = getDb().prepare("SELECT key, value FROM settings ORDER BY key").all();
  return Object.fromEntries(rows.map((row) => [asText(row.key), asText(row.value)]));
}
