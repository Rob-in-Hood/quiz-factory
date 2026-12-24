import type { ReactNode } from "react";

type PanelElement = "div" | "article" | "section";

const PANEL = "rounded-card bg-surface shadow-card";

/** Единственная поверхность карточки в приложении: белая на фоне, отделена тенью и никогда рамкой. */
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
