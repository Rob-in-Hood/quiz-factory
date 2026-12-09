import type { Metadata } from "next";
import type { ReactNode } from "react";

import "./globals.css";

export const metadata: Metadata = {
  title: "Quiz Factory",
  description:
    "Popular topics from real sources, five generated quizzes per topic, adaptation driven by editor and player actions.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body className="bg-paper font-primary text-ink antialiased">{children}</body>
    </html>
  );
}
