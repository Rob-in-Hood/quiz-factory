import type { AdaptationParams } from "../../lib/adapt/select";
import { ADAPTATION, ADAPTATION_KEYS } from "../../lib/consts";
import { formatPoints, formatSigned } from "../../lib/format";
import { Panel } from "../ui/panel";
import { PARAM_LABELS } from "./adaptation-labels";

type ParamRow = {
  key: string;
  label: string;
  value: string;
  rule: string;
};

/** The current value of every adaptation parameter with the rule that moves it. */
export function ParametersPanel({ params }: { params: AdaptationParams }) {
  const rows: ParamRow[] = [
    {
      key: ADAPTATION_KEYS.abilityStart,
      label: PARAM_LABELS[ADAPTATION_KEYS.abilityStart],
      value: formatPoints(params.abilityStart),
      rule: `С какой способности начинается каждая попытка. Допустимо от ${ADAPTATION.levelMin} до ${ADAPTATION.levelMax}.`,
    },
    {
      key: ADAPTATION_KEYS.stepUp,
      label: PARAM_LABELS[ADAPTATION_KEYS.stepUp],
      value: formatSigned(params.stepUp),
      rule: "Два верных ответа подряд поднимают способность на этот шаг.",
    },
    {
      key: ADAPTATION_KEYS.stepDown,
      label: PARAM_LABELS[ADAPTATION_KEYS.stepDown],
      value: formatSigned(params.stepDown),
      rule: "Одна ошибка опускает способность на этот шаг.",
    },
    {
      key: ADAPTATION_KEYS.difficultyBias,
      label: PARAM_LABELS[ADAPTATION_KEYS.difficultyBias],
      value: formatSigned(params.difficultyBias),
      rule: `Средняя точность всех попыток ниже ${ADAPTATION.lowAccuracy * 100}% даёт ${formatSigned(ADAPTATION.difficultyBiasMin)}, выше ${ADAPTATION.highAccuracy * 100}% — ${formatSigned(ADAPTATION.difficultyBiasMax)}, между ними ${formatSigned(ADAPTATION.difficultyBias)}. Переносится на цель каждого нового вопроса.`,
    },
  ];

  return (
    <Panel as="section" className="flex flex-col gap-5 p-5 sm:p-6">
      <div className="flex flex-col gap-2">
        <h2 className="font-secondary text-2xl leading-tight font-medium text-ink">Параметры</h2>
        <p className="max-w-xl text-sm leading-relaxed text-muted">
          Значения, из которых складывается цель сложности, и правило, по которому каждое из них
          меняется.
        </p>
      </div>

      <ul className="flex flex-col gap-4">
        {rows.map((row) => (
          <li
            key={row.key}
            className="flex flex-col gap-1 border-t border-line pt-4 first:border-0 first:pt-0"
          >
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm leading-snug text-ink">{row.label}</span>
              <span className="shrink-0 text-lg leading-none font-semibold tabular-nums text-ink">
                {row.value}
              </span>
            </div>
            <p className="text-xs leading-snug text-muted">{row.rule}</p>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
