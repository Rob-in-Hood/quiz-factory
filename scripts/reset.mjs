import { rm, stat } from "node:fs/promises";
import { join } from "node:path";

const TARGETS = [
  join("data", "quiz-factory.db"),
  join("data", "quiz-factory.db-wal"),
  join("data", "quiz-factory.db-shm"),
  join("data", "quiz-factory.db-journal"),
  join("data", "cache"),
];

const removed = [];

for (const target of TARGETS) {
  const path = join(process.cwd(), target);
  try {
    await stat(path);
  } catch {
    continue;
  }
  await rm(path, { recursive: true, force: true });
  removed.push(target);
}

if (removed.length === 0) {
  console.log("Nothing to remove: the database and the cache are already absent.");
} else {
  console.log(`Removed: ${removed.join(", ")}`);
  console.log("The database is recreated on the next start of the app.");
}
