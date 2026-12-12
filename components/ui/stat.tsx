export type Stat = {
  label: string;
  value: string;
  /** Read by screen readers only, when the value alone is ambiguous («—»). */
  hint?: string;
};

/** Equal columns, so two topics can be compared by eye: the same track, the same right edge. */
export function StatList({
  items,
  className = "",
  columns = 2,
}: {
  items: readonly Stat[];
  className?: string;
  columns?: 2 | 3;
}) {
  const track = columns === 3 ? "grid-cols-3" : "grid-cols-2";

  return (
    <dl className={`grid ${track} gap-x-4 gap-y-3 ${className}`.trim()}>
      {items.map((item) => (
        <div key={item.label} className="flex min-w-0 flex-col gap-1">
          <dt className="text-xs leading-snug text-muted">{item.label}</dt>
          <dd className="mt-auto text-lg leading-none font-semibold tabular-nums text-ink sm:text-xl">
            {item.value}
            {item.hint ? <span className="sr-only"> {item.hint}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}
