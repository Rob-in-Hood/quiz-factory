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
}: {
  items: readonly Stat[];
  className?: string;
}) {
  return (
    <dl className={`grid grid-cols-2 gap-x-4 gap-y-3 ${className}`.trim()}>
      {items.map((item) => (
        <div key={item.label} className="flex min-w-0 flex-col gap-1">
          <dt className="text-xs leading-snug text-muted">{item.label}</dt>
          <dd className="text-xl leading-none font-semibold tabular-nums text-ink">
            {item.value}
            {item.hint ? <span className="sr-only"> {item.hint}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}
