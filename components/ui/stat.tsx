import { Skeleton } from "./skeleton";

export type Stat = {
  label: string;
  value: string;
  /** Образец значения, который держит строку, пока грузится настоящее. */
  placeholder?: string;
  /** Читается только программами чтения с экрана, когда само значение неоднозначно («—»). */
  hint?: string;
};

/** Равные колонки, чтобы две темы можно было сравнить глазом: одна сетка, один правый край. */
export function StatList({
  items,
  className = "",
  columns = 2,
  loading = false,
}: {
  items: readonly Stat[];
  className?: string;
  columns?: 2 | 3;
  loading?: boolean;
}) {
  const track = columns === 3 ? "grid-cols-3" : "grid-cols-2";

  return (
    <dl className={`grid ${track} gap-x-4 gap-y-3 ${className}`.trim()}>
      {items.map((item) => (
        <div key={item.label} className="flex min-w-0 flex-col gap-1">
          <dt className="text-xs leading-snug text-muted">{item.label}</dt>
          <Skeleton loading={loading} placeholder={item.placeholder}>
            <dd className="mt-auto text-lg leading-none font-semibold tabular-nums text-ink sm:text-xl">
              {item.value}
              {item.hint ? <span className="sr-only"> {item.hint}</span> : null}
            </dd>
          </Skeleton>
        </div>
      ))}
    </dl>
  );
}
