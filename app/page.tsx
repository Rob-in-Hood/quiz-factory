import Link from "next/link";
import { Suspense } from "react";
import { FeedSkeleton } from "@/components/feed/feed-skeleton";
import { TopicCard } from "@/components/feed/topic-card";
import { ErrorPanel } from "@/components/ui/error-panel";
import { Panel } from "@/components/ui/panel";
import { runAction } from "@/lib/errors";
import { loadFeed } from "@/lib/feed";
import { formatRankingDate } from "@/lib/format";

// The feed reads live data and writes a snapshot, so the page renders on request.
export const dynamic = "force-dynamic";

export default function TopicFeedPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col gap-12 px-4 py-10 sm:px-8 sm:py-16">
      <header className="flex flex-col gap-4">
        <p className="text-xs font-medium uppercase tracking-widest text-accent">Темы</p>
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
        <Suspense fallback={<FeedSkeleton />}>
          <TopicList />
        </Suspense>
      </section>

      <footer className="mt-auto flex flex-wrap items-baseline justify-between gap-2 border-t border-line pt-4 text-xs text-muted">
        <span>Источники: Википедия · Викисклад</span>
        <Link
          href="/adaptation"
          className="underline-offset-4 transition-colors ease-snappy hover:text-accent hover:underline"
        >
          Адаптация →
        </Link>
      </footer>
    </main>
  );
}

async function TopicList() {
  const result = await runAction("load feed", () => loadFeed());
  if (!result.ok) {
    return <ErrorPanel error={result.error} titleAs="h3" showHomeLink={false} />;
  }

  const feed = result.data;
  if (feed.topics.length === 0) {
    return (
      <Panel className="flex flex-col gap-2 p-6 sm:p-8">
        <h3 className="font-secondary text-xl font-medium text-ink">Лента пуста</h3>
        <p className="max-w-xl text-sm leading-relaxed text-muted">
          В сегодняшнем рейтинге нет темы, из которой получится викторина. Загляните позже: рейтинг
          обновляется раз в сутки.
        </p>
      </Panel>
    );
  }

  const date = feed.rankingDate
    ? `Рейтинг Википедии за ${formatRankingDate(feed.rankingDate)}.`
    : "Рейтинг Википедии.";

  return (
    <>
      <div className="flex flex-col gap-1">
        <p className="text-sm text-muted">{date}</p>
        <p className="max-w-2xl text-sm leading-relaxed text-muted">
          Порядок — суточный рейтинг Википедии. Рядом с каждой темой её числа: просмотры за неделю,
          изменение за неделю и место в рейтинге.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {feed.topics.map((topic, index) => (
          <TopicCard key={topic.id} topic={topic} position={index + 1} />
        ))}
      </div>
    </>
  );
}

