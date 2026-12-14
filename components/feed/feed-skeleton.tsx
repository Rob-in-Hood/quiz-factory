const CARDS = [0, 1, 2, 3];

/** Shown while the feed is built: the first run visits Wikipedia for every card. */
export function FeedSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <p className="max-w-2xl text-sm leading-relaxed text-muted">
        Собираем ленту: рейтинг Википедии, динамика и изображения. Первый запуск идёт дольше, дальше
        лента берётся из базы.
      </p>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        {CARDS.map((card) => (
          <div
            key={card}
            aria-hidden="true"
            className="flex animate-pulse flex-col gap-4 rounded-card bg-surface p-5 shadow-card sm:p-6"
          >
            <div className="h-5 w-2/3 rounded bg-inset" />
            <div className="h-3 w-full rounded bg-inset" />
            <div className="h-3 w-5/6 rounded bg-inset" />
            <div className="h-10 w-full rounded bg-inset" />
            <div className="h-6 w-1/3 self-end rounded bg-inset" />
          </div>
        ))}
      </div>
    </div>
  );
}
