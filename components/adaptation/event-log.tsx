import type { AdaptationEvent } from "../../lib/db/adaptation-events";
import { formatSigned, formatTimestamp } from "../../lib/format";
import { Panel } from "../ui/panel";
import { Skeleton } from "../ui/skeleton";
import { eventDetails, paramLabel, REASON_LABELS, TRIGGER_LABELS } from "./adaptation-labels";

/** One line of the log: the parameter, before → after, the time, the reason and the cause. */
type Row = {
  key: string;
  label: string;
  change: string;
  meta: string;
  details: string | null;
};

/** Sample lines that hold the height three moves take while the log is read. */
const SAMPLE_ROWS: Row[] = [0, 1, 2].map((slot) => ({
  key: `slot-${slot}`,
  label: "Смещение сложности",
  change: "0 → −1",
  meta: "23 декабря 2026, 17:19 UTC · средняя точность попыток · игрок",
  details: "попытка №1 · средняя точность 0% · всего попыток: 1",
}));

type Props = {
  events?: readonly AdaptationEvent[];
  loading?: boolean;
};

/** Every recorded move newest first: the parameter, before → after, the reason and the cause. */
export function EventLog({ events, loading = false }: Props) {
  const rows: Row[] = loading
    ? SAMPLE_ROWS
    : (events ?? []).map((event) => ({
        key: `event-${event.id}`,
        label: paramLabel(event.key),
        change: `${formatSigned(event.before)} → ${formatSigned(event.after)}`,
        meta: `${formatTimestamp(event.createdAt)} · ${REASON_LABELS[event.reason]} · ${TRIGGER_LABELS[event.trigger]}`,
        details: eventDetails(event),
      }));

  return (
    <Panel as="section" className="flex flex-col gap-5 p-5 sm:p-6">
      <div className="flex flex-col gap-2">
        <h2 className="font-secondary text-2xl leading-tight font-medium text-ink">
          Журнал изменений
        </h2>
        <p className="max-w-xl text-sm leading-relaxed text-muted">
          Каждая строка — сдвиг параметра: было → стало, причина и что его вызвало. Сдвиг, который
          ничего не изменил, в журнал не попадает.
        </p>
      </div>

      {!loading && rows.length === 0 ? (
        <p className="text-sm leading-relaxed text-muted">
          Пока ни одна попытка не сдвинула параметры: журнал заполнится после первых пройденных
          викторин.
        </p>
      ) : (
        <ul className="flex flex-col">
          {rows.map((row) => (
            <li
              key={row.key}
              className="flex flex-col gap-1 border-t border-line py-4 first:border-0 first:pt-0 last:pb-0"
            >
              <Skeleton loading={loading} placeholder={row.label}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <span className="text-sm font-semibold text-ink">{row.label}</span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">
                    {row.change}
                  </span>
                </div>
              </Skeleton>
              <Skeleton loading={loading} placeholder={row.meta}>
                <p className="text-xs leading-snug text-muted">{row.meta}</p>
              </Skeleton>
              {row.details ? (
                <Skeleton loading={loading} placeholder={row.details}>
                  <p className="text-xs leading-snug text-muted">{row.details}</p>
                </Skeleton>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
