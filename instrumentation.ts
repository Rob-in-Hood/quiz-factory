export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getDb, resolveDbPath } = await import("./lib/db/client");
    getDb();
    console.log(`[db] SQLite ready at ${resolveDbPath()}`);
  }
}
