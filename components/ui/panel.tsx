import type { ReactNode } from "react";

type PanelElement = "div" | "article" | "section";

const PANEL = "rounded-card bg-surface shadow-card";

/** The one card surface of the app: white on the canvas, separated by a shadow, never by a border. */
export function Panel({
  children,
  className = "",
  as = "div",
}: {
  children: ReactNode;
  className?: string;
  as?: PanelElement;
}) {
  const Tag = as;
  return <Tag className={`${PANEL} ${className}`.trim()}>{children}</Tag>;
}
