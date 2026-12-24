import type { AdaptationParams } from "./adapt/select";
import { readAdaptationParams } from "./adapt/state";
import { listAdaptationEvents, type AdaptationEvent } from "./db/repo";

/** Экран `/adaptation`: текущие параметры и последние сдвиги в журнале. */
export type AdaptationView = {
  params: AdaptationParams;
  events: AdaptationEvent[];
};

export function loadAdaptation(): AdaptationView {
  return { params: readAdaptationParams(), events: listAdaptationEvents() };
}
