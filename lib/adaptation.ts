import type { AdaptationParams } from "./adapt/select";
import { readAdaptationParams } from "./adapt/state";
import { listAdaptationEvents, type AdaptationEvent } from "./db/repo";

/** The `/adaptation` screen: the current parameters and the newest moves of the log. */
export type AdaptationView = {
  params: AdaptationParams;
  events: AdaptationEvent[];
};

export function loadAdaptation(): AdaptationView {
  return { params: readAdaptationParams(), events: listAdaptationEvents() };
}
