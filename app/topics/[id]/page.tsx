import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FactsPanel } from "@/components/topic/facts-panel";
import { MediaPanel } from "@/components/topic/media-panel";
import { PopularityPanel } from "@/components/topic/popularity-panel";
import { QuizSetsPanel } from "@/components/topic/quiz-sets-panel";
import { SourcesPanel } from "@/components/topic/sources-panel";
import { TopicMaterials } from "@/components/topic/topic-materials";
import { RUN_STAGES, TOPIC_SOURCE_KINDS } from "@/lib/consts";
import { getTopic, listFacts, listTopicSources } from "@/lib/db/repo";
import { loadTopicQuizzes } from "@/lib/topic-quizzes";

// Страница читает базу и может обратиться к вики, поэтому рендерится по запросу.
export const dynamic = "force-dynamic";

/** `1e3` и `0x10` — числа для `Number`, но не id, которые редактор стал бы кому-то присылать. */
function parseTopicId(id: string): number | null {
  return /^[1-9]\d*$/.test(id) ? Number(id) : null;
}

// Тема читается только из базы: метаданные не должны тратить запрос к вики.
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

  // Строка проверяется до начала потоковой отдачи, поэтому неверный id отвечает 404, а не потоковой страницей.
  const topic = getTopic(topicId);
  if (!topic) notFound();

  // Лид статьи — цитата, на которую будет ссылаться вопрос, поэтому страница печатает его один раз под заголовком.
  const article = listTopicSources(topicId).find(
    (source) => source.kind === TOPIC_SOURCE_KINDS.article,
  );
  const lead = article?.snippet ?? topic.summary;

  const quizzes = loadTopicQuizzes(topicId);
  const facts = listFacts(topicId);
  // Пустая панель фактов отправляет редактор к другой теме, только когда остановился этап фактов.
  const factsStageFailed = quizzes[0]?.failedStage === RUN_STAGES.facts;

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
      </header>

      {/* Главное действие стоит выше материалов: страница темы существует, чтобы делать викторины. */}
      <QuizSetsPanel topicId={topic.id} sets={quizzes} />

      {/* На узком экране объяснение идёт первым, на широком стоит рядом с материалами. */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <aside className="flex flex-col gap-6 lg:order-2">
          <PopularityPanel topic={topic} />
        </aside>

        <div className="flex flex-col gap-6 lg:order-1">
          <Suspense
            fallback={
              <>
                <SourcesPanel loading />
                <MediaPanel loading />
              </>
            }
          >
            <TopicMaterials topic={topic} />
          </Suspense>
          <FactsPanel facts={facts} factsStageFailed={factsStageFailed} />
        </div>
      </div>
    </main>
  );
}

