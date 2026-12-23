import type { AdaptationParams } from "../../lib/adapt/select";
import { targetEffect } from "../../lib/adapt/summary";
import { formatPoints, formatSigned } from "../../lib/format";
import { Panel } from "../ui/panel";
import { effectText } from "./adaptation-labels";

/** The target difficulty of a new attempt in words, with the numbers it is built from. */
export function EffectPanel({ params }: { params: AdaptationParams }) {
  const effect = targetEffect(params);

  return (
    <Panel as="section" className="flex flex-col gap-5 p-5 sm:p-6">
      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium uppercase tracking-widest text-accent">Эффект</p>
        <h2 className="font-secondary text-2xl leading-tight font-medium text-ink">
          {effectText(effect)}
        </h2>
      </div>

      <p className="max-w-xl text-sm leading-relaxed text-muted">
        Первый вопрос каждой попытки ищется по этой цели: стартовая способность{" "}
        {formatPoints(effect.start)} плюс смещение {formatSigned(params.difficultyBias)}. Дальше её
        двигают ответы: два верных подряд поднимают способность на{" "}
        {formatPoints(Math.abs(params.stepUp))}, ошибка опускает на{" "}
        {formatPoints(Math.abs(params.stepDown))}.
      </p>
    </Panel>
  );
}
