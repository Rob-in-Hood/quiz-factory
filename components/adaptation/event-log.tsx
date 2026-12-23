import type { AdaptationEvent } from "../../lib/db/adaptation-events";
import { formatSigned, formatTimestamp } from "../../lib/format";
import { Panel } from "../ui/panel";
import { eventDetails, paramLabel, REASON_LABELS, TRIGGER_LABELS } from "./adaptation-labels";

/** Every recorded move newest first: the parameter, before → after, the reason and the cause. */
export function EventLog({ events }: { events: readonly AdaptationEvent[] }) {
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

      {events.length === 0 ? (
        <p className="text-sm leading-relaxed text-muted">
          Пока ни одна попытка не сдвинула параметры: журнал заполнится после первых пройденных
          викторин.
        </p>
      ) : (
        <ul className="flex flex-col">
          {events.map((event) => (
            <EventRow key={event.id} event={event} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function EventRow({ event }: { event: AdaptationEvent }) {
  const details = eventDetails(event);

  return (
    <li className="flex flex-col gap-1 border-t border-line py-4 first:border-0 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="text-sm font-semibold text-ink">{paramLabel(event.key)}</span>
        <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">
          {formatSigned(event.before)} → {formatSigned(event.after)}
        </span>
      </div>
      <p className="text-xs leading-snug text-muted">
        {formatTimestamp(event.createdAt)} · {REASON_LABELS[event.reason]} ·{" "}
        {TRIGGER_LABELS[event.trigger]}
      </p>
      {details ? <p className="text-xs leading-snug text-muted">{details}</p> : null}
    </li>
  );
}
