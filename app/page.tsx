import Link from "next/link";
import { Suspense } from "react";
import { FeedList } from "@/components/feed/feed-list";
import { ErrorPanel } from "@/components/ui/error-panel";
import { Eyebrow } from "@/components/ui/eyebrow";
import { PageShell } from "@/components/ui/page-shell";
import { runAction } from "@/lib/errors";
import { loadFeed } from "@/lib/feed";

// Лента читает живые данные и пишет снимок, поэтому страница рендерится по запросу.
export const dynamic = "force-dynamic";

export default function TopicFeedPage() {
  return (
    <PageShell className="max-w-6xl gap-12 sm:py-16">
      <header className="flex flex-col gap-4">
        <Eyebrow>Темы</Eyebrow>
        <h1 className="max-w-3xl font-secondary text-4xl leading-[1.1] font-medium text-ink sm:text-5xl">
          Quiz Factory
        </h1>
        <p className="max-w-xl text-base leading-relaxed text-muted">
          Популярные темы из Википедии, пять викторин на каждую тему и сложность, которая
          подстраивается под игрока.
        </p>
      </header>

      <section className="flex flex-col gap-5">
        <h2 className="font-secondary text-2xl font-medium text-ink">Популярное сейчас</h2>
        <Suspense fallback={<FeedList loading />}>
          <TopicList />
        </Suspense>
      </section>

      <footer className="mt-auto flex flex-wrap items-baseline justify-between gap-2 border-t border-line pt-4 text-xs text-muted">
        <span>Источники: Википедия · Викисклад</span>
        <Link
          href="/adaptation"
          className="link-muted"
        >
          Адаптация →
        </Link>
      </footer>
    </PageShell>
  );
}

async function TopicList() {
  const result = await runAction("load feed", () => loadFeed());
  if (!result.ok) {
    return <ErrorPanel error={result.error} titleAs="h3" showHomeLink={false} />;
  }

  return <FeedList feed={result.data} />;
}

