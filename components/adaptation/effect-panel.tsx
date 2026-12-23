import type { AdaptationParams } from "../../lib/adapt/select";
import { targetEffect } from "../../lib/adapt/summary";
import { formatPoints, formatSigned } from "../../lib/format";
import { Panel } from "../ui/panel";
import { Skeleton } from "../ui/skeleton";
import { effectText } from "./adaptation-labels";

type Props = {
  params?: AdaptationParams;
  loading?: boolean;
};

/** Sample copy that holds the effect block while the parameters are read. */
const SAMPLE = {
  effect: "Целевая сложность совпадает со стартом: 2",
  rule: "Первый вопрос каждой попытки ищется по этой цели: стартовая способность 2 плюс смещение 0. Дальше её двигают ответы: два верных подряд поднимают способность на 1, ошибка опускает на 1.",
};

/** The target difficulty of a new attempt in words, with the numbers it is built from. */
export function EffectPanel({ params, loading = false }: Props) {
  const effect = params ? targetEffect(params) : null;

  return (
    <Panel as="section" className="flex flex-col gap-5 p-5 sm:p-6">
      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium uppercase tracking-widest text-accent">Эффект</p>
        <Skeleton loading={loading} placeholder={SAMPLE.effect}>
          <h2 className="font-secondary text-2xl leading-tight font-medium text-ink">
            {effect ? effectText(effect) : ""}
          </h2>
        </Skeleton>
      </div>

      <Skeleton loading={loading} placeholder={SAMPLE.rule}>
        <p className="max-w-xl text-sm leading-relaxed text-muted">
          {effect && params ? (
            <>
              Первый вопрос каждой попытки ищется по этой цели: стартовая способность{" "}
              {formatPoints(effect.start)} плюс смещение {formatSigned(params.difficultyBias)}. Дальше
              её двигают ответы: два верных подряд поднимают способность на{" "}
              {formatPoints(Math.abs(params.stepUp))}, ошибка опускает на{" "}
              {formatPoints(Math.abs(params.stepDown))}.
            </>
          ) : null}
        </p>
      </Skeleton>
    </Panel>
  );
}
