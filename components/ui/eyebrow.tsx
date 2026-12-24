import type { ReactNode } from "react";

/** Надзаголовок экрана или блока: одна строка мелкими прописными над заголовком. */
export function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="text-xs font-medium uppercase tracking-widest text-accent">{children}</p>;
}
