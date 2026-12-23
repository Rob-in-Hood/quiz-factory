import type { FeedView } from "../../lib/feed";
import { formatRankingDate } from "../../lib/format";
import { Panel } from "../ui/panel";
import { Skeleton } from "../ui/skeleton";
import { TopicCard } from "./topic-card";

const SLOTS = [1, 2, 3, 4];

type Props = {
  feed?: FeedView;
  loading?: boolean;
};

/** The feed list: the ranking date above the cards, each card holding its own place while it loads. */
export function FeedList({ feed, loading = false }: Props) {
  if (!loading && feed !== undefined && feed.topics.length === 0) {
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

  const date = feed?.rankingDate
    ? `Рейтинг Википедии за ${formatRankingDate(feed.rankingDate)}.`
    : "Рейтинг Википедии.";

  return (
    <>
      <div className="flex flex-col gap-1">
        <Skeleton loading={loading} placeholder="Рейтинг Википедии за 22 декабря 2026.">
          <p className="text-sm text-muted">{date}</p>
        </Skeleton>
        <p className="max-w-2xl text-sm leading-relaxed text-muted">
          Порядок — суточный рейтинг Википедии. Рядом с каждой темой её числа: просмотры за неделю,
          изменение за неделю и место в рейтинге.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {loading
          ? SLOTS.map((position) => (
              <TopicCard key={position} position={position} loading />
            ))
          : (feed?.topics ?? []).map((topic, index) => (
              <TopicCard key={topic.id} topic={topic} position={index + 1} />
            ))}
      </div>
    </>
  );
}
