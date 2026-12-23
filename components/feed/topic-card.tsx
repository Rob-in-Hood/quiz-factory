import Image from "next/image";
import Link from "next/link";
import { TREND } from "../../lib/consts";
import type { Topic } from "../../lib/db/repo";
import { formatCount, formatDayRange, formatTrendValue } from "../../lib/format";
import type { TopicMediaItem } from "../../lib/types";
import { Panel } from "../ui/panel";
import { Skeleton } from "../ui/skeleton";
import { StatList, type Stat } from "../ui/stat";
import { Sparkline } from "./sparkline";

/** Sample copy that holds the card's lines while its topic is on its way. */
const SAMPLE = {
  title: "Зимнее солнцестояние",
  summary:
    "Момент, когда Солнце проходит для Северного полушария через самую южную точку эклиптики или в Южном полушарии через самую северную.",
  period: "16–22 дек",
  credit: "Иллюстрация: автор · лицензия · Викисклад",
};

type Props = {
  topic?: Topic;
  position: number;
  loading?: boolean;
};

/** One ranked topic: its place in the feed, what it is, and the three numbers the wiki publishes. */
export function TopicCard({ topic, position, loading = false }: Props) {
  const days = topic?.daily.slice(-TREND.weekDays) ?? [];
  const period = formatDayRange(days.map((day) => day.date));
  const media = topic?.leadMedia ?? null;

  return (
    <Panel as="article" className="flex flex-col gap-5 p-5 sm:p-6">
      <div className="flex items-baseline gap-4">
        <span className="flex w-12 shrink-0 flex-col gap-1">
          <Skeleton loading={loading}>
            <span className="font-secondary text-xl leading-none font-medium text-muted sm:text-2xl">
              {position}
            </span>
          </Skeleton>
          <span className="text-xs leading-none text-muted">в ленте</span>
        </span>

        <div className="min-w-0 flex-1">
          <Skeleton loading={loading} placeholder={SAMPLE.title}>
            <h3 className="font-secondary text-xl leading-snug font-medium text-ink sm:text-2xl">
              {topic ? (
                <Link
                  href={`/topics/${topic.id}`}
                  className="underline-offset-4 transition-colors ease-snappy hover:text-accent"
                >
                  {topic.title}
                </Link>
              ) : null}
            </h3>
          </Skeleton>
          {loading || topic?.summary ? (
            <Skeleton loading={loading} placeholder={SAMPLE.summary}>
              <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-muted">
                {topic?.summary}
              </p>
            </Skeleton>
          ) : null}
        </div>

        {media ? (
          <Image
            src={media.thumbUrl}
            alt=""
            width={64}
            height={64}
            /* The card goes to the wiki's CDN too: the proxy is the part that times out. */
            unoptimized
            className="hidden h-16 w-16 shrink-0 self-start rounded-ticket object-cover sm:block"
          />
        ) : loading ? (
          <Skeleton
            loading
            shape="control"
            className="hidden size-16 shrink-0 self-start sm:block"
          >
            <span className="block size-full" />
          </Skeleton>
        ) : null}
      </div>

      <StatList className="mt-auto" columns={3} items={statItems(topic)} loading={loading} />

      {loading || days.length > 0 ? (
        <Skeleton loading={loading}>
          <figure className="flex flex-col gap-2">
            {days.length > 0 ? (
              <Sparkline
                days={days}
                label={`Просмотры по дням, ${period}: ${days
                  .map((day) => formatCount(day.views))
                  .join(", ")}`}
              />
            ) : (
              <span className="block h-10 w-full" />
            )}
            <Skeleton loading={loading} placeholder={SAMPLE.period}>
              <figcaption className="text-xs text-muted">{period}</figcaption>
            </Skeleton>
          </figure>
        </Skeleton>
      ) : null}

      {media ? (
        <MediaCredit media={media} />
      ) : loading ? (
        <Skeleton loading placeholder={SAMPLE.credit}>
          <p className="hidden text-xs leading-snug text-muted sm:block" />
        </Skeleton>
      ) : null}
    </Panel>
  );
}

function statItems(topic: Topic | undefined): Stat[] {
  return [
    {
      label: "Просмотры за 7 дней",
      value: topic ? formatCount(topic.views7d) : "",
      placeholder: "35 631",
    },
    {
      label: "Динамика за неделю",
      value: topic ? (topic.hasBaseline ? formatTrendValue(topic.trendPct) : "—") : "",
      placeholder: "×69,8",
      hint: topic && !topic.hasBaseline ? "нет базы для сравнения" : undefined,
    },
    {
      label: "Место в суточном рейтинге",
      value: topic ? (topic.rank === null ? "—" : String(topic.rank)) : "",
      placeholder: "5",
      hint: topic?.rank === null ? "нет места в суточном рейтинге" : undefined,
    },
  ];
}

/** Licence, author and the file page: the credit is required next to the image, and hides with it. */
function MediaCredit({ media }: { media: TopicMediaItem }) {
  return (
    <p className="hidden text-xs leading-snug text-muted sm:block">
      Иллюстрация: {media.author ?? "автор не указан"} ·{" "}
      <CreditLink href={media.licenseUrl ?? media.filePageUrl}>
        {media.license ?? "лицензия не указана"}
      </CreditLink>{" "}
      · <CreditLink href={media.filePageUrl}>Викисклад</CreditLink>
    </p>
  );
}

function CreditLink({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="underline underline-offset-2 transition-colors ease-snappy hover:text-accent"
    >
      {children}
    </a>
  );
}

