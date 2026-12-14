import { TOPIC_SOURCE_KINDS } from "../../lib/consts";
import type { TopicSource } from "../../lib/db/repo";
import { Panel } from "../ui/panel";

const KIND_LABEL: Record<TopicSource["kind"], string> = {
  [TOPIC_SOURCE_KINDS.article]: "Статья",
  [TOPIC_SOURCE_KINDS.commons]: "Файлы",
};

/** Every source is a link: a fact or a question is only as good as the page it comes from. */
export function SourcesPanel({ sources }: { sources: readonly TopicSource[] }) {
  return (
    <Panel as="section" className="flex flex-col gap-4 p-5 sm:p-6">
      <h2 className="font-secondary text-2xl leading-tight font-medium text-ink">Источники</h2>

      <ul className="flex flex-col divide-y divide-line">
        {sources.map((source) => (
          <li key={source.id} className="flex items-baseline justify-between gap-3 py-3 first:pt-0 last:pb-0">
            <a
              href={source.url}
              target="_blank"
              rel="noreferrer"
              className="text-sm leading-snug font-semibold text-ink underline underline-offset-4 transition-colors ease-snappy hover:text-accent"
            >
              {source.title}
            </a>
            <span className="shrink-0 text-xs uppercase tracking-wide text-muted">
              {KIND_LABEL[source.kind]}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
