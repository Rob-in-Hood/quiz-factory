import { sparklineGeometry } from "../../lib/sparkline";
import type { DailyViews } from "../../lib/types";

const WIDTH = 280;
const HEIGHT = 40;

/** The 7-day line of a card: a full-width band, so it never hangs alone in a row. */
export function Sparkline({ days, label }: { days: readonly DailyViews[]; label: string }) {
  const { line, area } = sparklineGeometry(
    days.map((day) => day.views),
    WIDTH,
    HEIGHT,
  );
  if (!line) return null;

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      className="h-10 w-full"
      preserveAspectRatio="none"
    >
      <title>{label}</title>
      <path d={area} className="fill-accent-soft" />
      <path
        d={line}
        className="fill-none stroke-accent"
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
