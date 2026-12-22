/** Requests go one at a time; a `429` closes its host until the moment the server named. */
const nextAllowedAt = new Map<string, number>();
let queue: Promise<void> = Promise.resolve();

/** Runs `work` in the single request slot, after the host's window, waiting no longer than `patienceMs`. */
export function withSlot<T>(host: string, patienceMs: number, work: () => Promise<T>): Promise<T> {
  const turn = queue.then(async () => {
    const wait = Math.min((nextAllowedAt.get(host) ?? 0) - Date.now(), patienceMs);
    if (wait > 0) await sleep(wait);

    return work();
  });

  queue = turn.then(
    () => undefined,
    () => undefined,
  );
  return turn;
}

/** The server named when it serves this host again; nothing is guessed here. */
export function refused(host: string, waitMs: number): void {
  const until = Date.now() + Math.max(waitMs, 0);
  nextAllowedAt.set(host, Math.max(nextAllowedAt.get(host) ?? 0, until));
}

export function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

/** The wait a server named: seconds or an HTTP date; `undefined` when there is no usable value. */
export function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;

  const seconds = Number(value);
  if (Number.isFinite(seconds)) return seconds >= 0 ? seconds * 1000 : undefined;

  const date = Date.parse(value);
  if (!Number.isFinite(date)) return undefined;
  return Math.max(0, date - Date.now());
}

/** When the host's window closes; zero when there is none. */
export function windowEndsAt(host: string): number {
  return nextAllowedAt.get(host) ?? 0;
}

/** Tests reset the module between cases. */
export function resetThrottle(): void {
  nextAllowedAt.clear();
  queue = Promise.resolve();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
