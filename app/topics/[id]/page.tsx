import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MediaPanel } from "@/components/topic/media-panel";
import { PopularityPanel } from "@/components/topic/popularity-panel";
import { SourcesPanel } from "@/components/topic/sources-panel";
import { getTopic } from "@/lib/db/repo";
import { wikiArticleUrl } from "@/lib/format";
import { loadTopicPage } from "@/lib/topic";

// The page reads the database and may visit the wiki, so it renders on request.
export const dynamic = "force-dynamic";

/** `1e3` and `0x10` are numbers to `Number`, but not ids an editor would share. */
function parseTopicId(id: string): number | null {
  return /^[1-9]\d*$/.test(id) ? Number(id) : null;
}

// The topic is read from the database only: metadata must not spend a wiki request.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const topicId = parseTopicId(id);
  const topic = topicId === null ? undefined : getTopic(topicId);

  return { title: topic ? `${topic.title} — Quiz Factory` : "Тема не найдена — Quiz Factory" };
}

export default async function TopicPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const topicId = parseTopicId(id);

  if (topicId === null) notFound();

  const view = await loadTopicPage(topicId);
  if (view === null) notFound();

  const { topic, sources, media } = view;
  // The article lead is the quote a question will cite, so the page prints it once under the heading.
  const lead = sources.find((source) => source.kind === "article")?.snippet ?? topic.summary;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col gap-10 px-4 py-10 sm:px-8 sm:py-16">
      <nav className="text-sm">
        <Link
          href="/"
          className="text-muted underline-offset-4 transition-colors ease-snappy hover:text-accent hover:underline"
        >
          ← Все темы
        </Link>
      </nav>

      <header className="flex flex-col gap-4">
        <p className="text-xs font-medium uppercase tracking-widest text-accent">Тема</p>
        <h1 className="max-w-3xl font-secondary text-4xl leading-[1.1] font-medium text-ink sm:text-5xl">
          {topic.title}
        </h1>
        {lead ? (
          <p className="line-clamp-4 max-w-2xl text-base leading-relaxed text-muted">{lead}</p>
        ) : null}
        <p className="text-sm text-muted">
          <a
            href={wikiArticleUrl(topic.project, topic.wikiTitle)}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4 transition-colors ease-snappy hover:text-accent"
          >
            Статья в Википедии
          </a>
        </p>
      </header>

      {/* On a narrow screen the explanation comes first; on a wide one it stands beside the materials. */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <aside className="flex flex-col gap-6 lg:order-2">
          <PopularityPanel topic={topic} />
        </aside>

        <div className="flex flex-col gap-6 lg:order-1">
          <SourcesPanel sources={sources} />
          <MediaPanel media={media} />
        </div>
      </div>
    </main>
  );
}
