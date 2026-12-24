import { TOPIC_SOURCE_KINDS } from "../../lib/consts";
import type { TopicSource } from "../../lib/db/repo";
import { Panel } from "../ui/panel";
import { Skeleton } from "../ui/skeleton";

const KIND_LABEL: Record<TopicSource["kind"], string> = {
  [TOPIC_SOURCE_KINDS.article]: "Статья",
  [TOPIC_SOURCE_KINDS.commons]: "Файлы",
};

const SAMPLE_ROWS: readonly { title: string; kind: TopicSource["kind"] }[] = [
  { title: "Зимнее солнцестояние", kind: TOPIC_SOURCE_KINDS.article },
  { title: "Викисклад", kind: TOPIC_SOURCE_KINDS.commons },
];

type Row = { key: string; title: string; kind: TopicSource["kind"]; url: string | null };

type Props = {
  sources?: readonly TopicSource[];
  loading?: boolean;
};

/** Каждый источник — ссылка: факт или вопрос хорош ровно настолько, насколько хороша страница, откуда он взят. */
export function SourcesPanel({ sources, loading = false }: Props) {
  const rows: Row[] = loading
    ? SAMPLE_ROWS.map((row, index) => ({ key: `slot-${index}`, ...row, url: null }))
    : (sources ?? []).map((source) => ({
        key: `source-${source.id}`,
        title: source.title,
        kind: source.kind,
        url: source.url,
      }));

  return (
    <Panel as="section" className="flex flex-col gap-4 p-5 sm:p-6">
      <h2 className="font-secondary text-2xl leading-tight font-medium text-ink">Источники</h2>

      {!loading && rows.length === 0 ? (
        <p className="text-sm leading-relaxed text-muted">
          Источников пока нет: откройте тему позже — материалы придут из Википедии.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {rows.map((row) => (
            <li key={row.key} className="py-3 first:pt-0 last:pb-0">
              <div className="flex items-baseline justify-between gap-3">
                <Skeleton loading={loading} placeholder={row.title}>
                  {row.url === null ? (
                    <span className="text-sm leading-snug font-semibold text-ink underline underline-offset-4">
                      {row.title}
                    </span>
                  ) : (
                    <a
                      href={row.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm leading-snug font-semibold text-ink underline underline-offset-4 transition-colors ease-snappy hover:text-accent"
                    >
                      {row.title}
                    </a>
                  )}
                </Skeleton>
                <Skeleton loading={loading}>
                  <span className="shrink-0 text-xs uppercase tracking-wide text-muted">
                    {KIND_LABEL[row.kind]}
                  </span>
                </Skeleton>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
