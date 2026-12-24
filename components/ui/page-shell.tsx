import type { ReactNode } from "react";

const SHELL = "mx-auto flex min-h-dvh w-full flex-col px-4 py-10 sm:px-8";

/** Оболочка экрана: общая колонка и внешние отступы; ширину и зазор страница передаёт классами. */
export function PageShell({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <main className={`${SHELL} ${className}`.trim()}>{children}</main>;
}
