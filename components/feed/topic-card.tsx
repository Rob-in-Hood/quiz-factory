import Image from "next/image";
import { TREND } from "../../lib/consts";
import type { Topic } from "../../lib/db/repo";
import {
  formatCount,
  formatDayRange,
  formatScore,
  formatTrendValue,
  wikiArticleUrl,
} from "../../lib/format";
import type { TopicMediaItem } from "../../lib/types";
import { Panel } from "../ui/panel";
import { StatList } from "../ui/stat";
import { Sparkline } from "./sparkline";

/** One ranked topic: its place in the feed, what it is, and the three terms of its score. */
export function TopicCard({ topic, position }: { topic: Topic; position: number }) {
  const days = topic.daily.slice(-TREND.weekDays);
  const period = formatDayRange(days.map((day) => day.date));
  const media = topic.leadMedia;

  return (
    <Panel as="article" className="flex flex-col gap-5 p-5 sm:p-6">
      <div className="flex items-baseline gap-4">
        <span className="flex w-12 shrink-0 flex-col gap-1">
          <span className="font-secondary text-xl leading-none font-medium text-muted sm:text-2xl">
            {position}
          </span>
          <span className="text-xs leading-none text-muted">в ленте</span>
        </span>

        <div className="min-w-0 flex-1">
          <h3 className="font-secondary text-xl leading-snug font-medium text-ink sm:text-2xl">
            <a
              href={wikiArticleUrl(topic.project, topic.wikiTitle)}
              target="_blank"
              rel="noreferrer"
              className="underline-offset-4 transition-colors ease-snappy hover:text-accent"
            >
              {topic.title}
            </a>
          </h3>
          {topic.summary ? (
            <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-muted">{topic.summary}</p>
          ) : null}
        </div>

        {media ? (
          <Image
            src={media.thumbUrl}
            alt=""
            width={64}
            height={64}
            className="hidden h-16 w-16 shrink-0 self-start rounded-ticket object-cover sm:block"
          />
        ) : null}
      </div>

      <StatList
        className="mt-auto"
        columns={3}
        items={[
          { label: "Просмотры за 7 дней", value: formatCount(topic.views7d) },
          topic.hasBaseline
            ? { label: "Динамика за неделю", value: formatTrendValue(topic.trendPct) }
            : { label: "Динамика за неделю", value: "—", hint: "нет базы для сравнения" },
          {
            label: "Место в суточном рейтинге",
            value: topic.rank === null ? "—" : String(topic.rank),
            hint: topic.rank === null ? "нет места в суточном рейтинге" : undefined,
          },
        ]}
      />

      {days.length > 0 ? (
        <figure className="flex flex-col gap-2">
          <Sparkline
            days={days}
            label={`Просмотры по дням, ${period}: ${days
              .map((day) => formatCount(day.views))
              .join(", ")}`}
          />
          <figcaption className="text-xs text-muted">{period}</figcaption>
        </figure>
      ) : null}

      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-xs leading-snug text-muted">Оценка популярности</p>
          <p className="text-2xl leading-none font-semibold tabular-nums text-ink">
            {formatScore(topic.popularity)}
            <span className="ml-1.5 text-sm font-normal text-muted">из 100</span>
          </p>
        </div>

        {media ? <MediaCredit media={media} /> : null}
      </div>
    </Panel>
  );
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

