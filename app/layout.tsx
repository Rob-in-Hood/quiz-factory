import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ToastProvider } from "@/components/toast/toast-provider";

import "./globals.css";

export const metadata: Metadata = {
  title: "Quiz Factory",
  description:
    "Популярные темы из Википедии, пять викторин на каждую тему и сложность, которая подстраивается под игрока.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="ru">
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
