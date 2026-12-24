/** Запросы идут по одному; `429` закрывает свой хост до момента, названного сервером. */
const nextAllowedAt = new Map<string, number>();
let queue: Promise<void> = Promise.resolve();

/** Выполняет `work` в единственном слоте запросов, после окна хоста и не дольше `patienceMs`. */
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

/** Сервер назвал, когда снова обслужит этот хост; здесь ничего не угадывается. */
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

/** Названное сервером ожидание: секунды или HTTP-дата; `undefined`, когда годного значения нет. */
export function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;

  const seconds = Number(value);
  if (Number.isFinite(seconds)) return seconds >= 0 ? seconds * 1000 : undefined;

  const date = Date.parse(value);
  if (!Number.isFinite(date)) return undefined;
  return Math.max(0, date - Date.now());
}

/** Когда закрывается окно хоста; ноль, если окна нет. */
export function windowEndsAt(host: string): number {
  return nextAllowedAt.get(host) ?? 0;
}

/** Тесты сбрасывают модуль между случаями. */
export function resetThrottle(): void {
  nextAllowedAt.clear();
  queue = Promise.resolve();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
