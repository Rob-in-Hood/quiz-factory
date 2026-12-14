import Link from "next/link";
import { RUN_STAGES, type RunStage } from "../../lib/consts";
import type { AppError } from "../../lib/types";
import { Panel } from "./panel";
import { RetryButton } from "./retry-button";

const STAGE_LABELS: Record<RunStage, string> = {
  [RUN_STAGES.sources]: "источники",
  [RUN_STAGES.facts]: "факты",
  [RUN_STAGES.questions]: "вопросы",
  [RUN_STAGES.media]: "медиа",
};

type Props = {
  error: AppError;
  digest?: string;
  titleAs?: "h1" | "h2" | "h3";
  showHomeLink?: boolean;
  onRetry?: () => void;
};

/** A failed load becomes a readable panel; Retry appears only when trying again may help. */
export function ErrorPanel({
  error,
  digest,
  titleAs = "h2",
  showHomeLink = true,
  onRetry,
}: Props) {
  const Heading = titleAs;

  return (
    <Panel as="section" className="flex flex-col gap-4 p-6 sm:p-8">
      <div className="flex flex-col gap-1">
        <p className="text-xs font-medium uppercase tracking-widest text-accent">Ошибка</p>
        <Heading
          className={
            titleAs === "h1"
              ? "max-w-xl font-secondary text-3xl leading-tight font-medium text-ink sm:text-4xl"
              : "max-w-xl font-secondary text-2xl leading-tight font-medium text-ink sm:text-3xl"
          }
        >
          {error.title}
        </Heading>
      </div>

      <p
        className={
          titleAs === "h1"
            ? "max-w-xl text-base leading-relaxed text-muted"
            : "max-w-xl text-sm leading-relaxed text-muted"
        }
      >
        {error.message}
      </p>
      {error.stage ? (
        <p className="text-xs uppercase tracking-wide text-muted">
          Этап: {STAGE_LABELS[error.stage]}
        </p>
      ) : null}
      {digest ? <p className="text-xs text-muted">Код для поиска в логах: {digest}</p> : null}

      {error.retryable || showHomeLink ? (
        <div className="flex flex-wrap gap-3">
          {error.retryable ? <RetryButton onRetry={onRetry} /> : null}
          {showHomeLink ? (
            <Link
              href="/"
              className="rounded-ticket border border-line px-4 py-2 text-sm font-semibold text-ink transition ease-snappy hover:border-accent"
            >
              На главную
            </Link>
          ) : null}
        </div>
      ) : null}
    </Panel>
  );
}
