import type { Topic } from "../../lib/db/repo";
import { formatCount, formatTrendValue } from "../../lib/format";
import { Panel } from "../ui/panel";

/** Три числа, которые публикует вики: оценки нет, поэтому не нужно объяснять ни формулу, ни веса. */
export function PopularityPanel({ topic }: { topic: Topic }) {
  const rows = [
    {
      label: "Просмотры за 7 дней",
      value: formatCount(topic.views7d),
      hint: "сумма просмотров статьи за последнюю неделю",
    },
    {
      label: "Динамика за неделю",
      value: topic.hasBaseline ? formatTrendValue(topic.trendPct) : "—",
      hint: topic.hasBaseline
        ? "последние три дня против предыдущей недели"
        : "нет предыдущей недели для сравнения",
    },
    {
      label: "Место в суточном рейтинге",
      value: topic.rank === null ? "—" : `№${topic.rank}`,
      hint: "позиция темы в суточном списке Википедии",
    },
  ];

  return (
    <Panel as="section" className="flex flex-col gap-5 p-5 sm:p-6">
      <div className="flex flex-col gap-2">
        <h2 className="font-secondary text-2xl leading-tight font-medium text-ink">
          Почему тема популярна
        </h2>
        <p className="text-sm leading-relaxed text-muted">
          Порядок в ленте задаёт суточный рейтинг Википедии. Тема попала в него по трём числам — они
          же и объясняют её место.
        </p>
      </div>

      <ul className="flex flex-col gap-4">
        {rows.map((row) => (
          <li
            key={row.label}
            className="flex flex-col gap-1 border-t border-line pt-4 first:border-0 first:pt-0"
          >
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm leading-snug text-ink">{row.label}</span>
              <span className="shrink-0 text-lg leading-none font-semibold tabular-nums text-ink">
                {row.value}
              </span>
            </div>
            <p className="text-xs leading-snug text-muted">{row.hint}</p>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
