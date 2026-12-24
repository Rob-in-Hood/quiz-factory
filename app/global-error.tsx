"use client";

import { useEffect } from "react";

/** Последняя линия защиты: корневой макет заменяется, поэтому стили встроенные. */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[render:root]", error);
  }, [error]);

  return (
    <html lang="ru">
      <body style={{ margin: 0, backgroundColor: "#f4f1ec", color: "#1b1815" }}>
        <main
          style={{
            maxWidth: "40rem",
            margin: "0 auto",
            padding: "4rem 1rem",
            display: "grid",
            gap: "1rem",
            fontFamily: "system-ui, sans-serif",
          }}
        >
          <h1 style={{ margin: 0, fontSize: "2rem", lineHeight: 1.2 }}>
            Приложение не смогло загрузиться
          </h1>
          <p style={{ margin: 0, color: "#6f6a61" }}>
            Подробности записаны в консоль. Перезагрузите страницу — данные не потеряны.
          </p>
          {error.digest ? (
            <p style={{ margin: 0, fontSize: "0.75rem", color: "#6f6a61" }}>
              Код для поиска в логах: {error.digest}
            </p>
          ) : null}
          <button
            type="button"
            onClick={reset}
            style={{
              justifySelf: "start",
              border: 0,
              borderRadius: "0.375rem",
              padding: "0.5rem 1rem",
              backgroundColor: "#a8432a",
              color: "#ffffff",
              fontSize: "0.875rem",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Перезагрузить
          </button>
        </main>
      </body>
    </html>
  );
}
