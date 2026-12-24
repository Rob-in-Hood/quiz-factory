import Link from "next/link";
import {
  FACT_SECTIONS,
  FACT_TYPES,
  type FactSection,
  type FactType,
} from "../../lib/consts";
import type { Fact } from "../../lib/db/repo";
import { Panel } from "../ui/panel";

const TYPE_LABELS: Record<FactType, string> = {
  [FACT_TYPES.date]: "дата",
  [FACT_TYPES.number]: "число",
  [FACT_TYPES.entity]: "имя",
  [FACT_TYPES.statement]: "утверждение",
};

const SECTION_LABELS: Record<FactSection, string> = {
  [FACT_SECTIONS.lead]: "лид",
  [FACT_SECTIONS.body]: "основной текст",
};

type Props = {
  facts: readonly Fact[];
  /** Истина, когда последний запуск остановился на этапе фактов: в статье слишком мало текста. */
  factsStageFailed: boolean;
};

/** Предложения, из которых строятся вопросы: каждое сохраняет формулировку самой статьи. */
export function FactsPanel({ facts, factsStageFailed }: Props) {
  return (
    <Panel as="section" className="flex flex-col gap-4 p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="font-secondary text-2xl leading-tight font-medium text-ink">Факты</h2>
        <p className="text-sm leading-relaxed text-muted">
          Предложения статьи, из которых собираются вопросы. Ни один вопрос не выходит за их пределы.
        </p>
      </div>

      {facts.length === 0 ? (
        factsStageFailed ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm leading-relaxed text-muted">
              В теме слишком мало фактов для вопросов — выберите другую тему в ленте.
            </p>
            <Link
              href="/"
              className="self-start text-sm font-semibold text-accent underline-offset-4 transition ease-snappy hover:underline"
            >
              ← Выбрать другую тему
            </Link>
          </div>
        ) : (
          <p className="text-sm leading-relaxed text-muted">
            Фактов пока нет: они появятся после первой генерации набора.
          </p>
        )
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {facts.map((fact) => (
            <li key={fact.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
              <p className="text-sm leading-relaxed text-ink">{fact.text}</p>
              <p className="text-xs uppercase tracking-wide text-muted">
                {TYPE_LABELS[fact.factType]} · {SECTION_LABELS[fact.section]}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
