import Image from "next/image";
import type { TopicMedia } from "../../lib/db/repo";
import { Panel } from "../ui/panel";
import { Skeleton } from "../ui/skeleton";

const SLOTS = [0, 1, 2, 3];

const SAMPLE = {
  caption: "Солнцестояние в Стоунхендже",
  author: "Автор файла",
  license: "CC BY-SA 4.0",
};

type Row = {
  key: string;
  thumbUrl: string | null;
  filePageUrl: string | null;
  caption: string | null;
  author: string | null;
  license: string | null;
};

type Props = {
  media?: readonly TopicMedia[];
  loading?: boolean;
};

/** Files with their credit: the licence and the author travel with the image, not in a footer. */
export function MediaPanel({ media, loading = false }: Props) {
  const rows: Row[] = loading
    ? SLOTS.map((slot) => ({
        key: `slot-${slot}`,
        thumbUrl: null,
        filePageUrl: null,
        caption: SAMPLE.caption,
        author: SAMPLE.author,
        license: SAMPLE.license,
      }))
    : (media ?? []).map((file) => ({
        key: `file-${file.id}`,
        thumbUrl: file.thumbUrl,
        filePageUrl: file.filePageUrl,
        caption: file.caption,
        author: file.author,
        license: file.license,
      }));

  return (
    <Panel as="section" className="flex flex-col gap-4 p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="font-secondary text-2xl leading-tight font-medium text-ink">Изображения</h2>
        <p className="text-sm leading-relaxed text-muted">
          Файлы с Викисклада: автор и лицензия взяты из описания файла.
        </p>
      </div>

      {!loading && rows.length === 0 ? (
        <p className="text-sm leading-relaxed text-muted">
          У темы нет файлов с указанной лицензией — вопросы построятся на тексте статьи.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {rows.map((row, index) => (
            <li key={row.key}>
              <figure className="flex flex-col gap-2">
                <Skeleton loading={loading} shape="control">
                  <div className="relative aspect-[4/3] overflow-hidden rounded-ticket bg-inset">
                    {row.thumbUrl === null ? null : (
                      /* The wiki serves a sized thumb from its own CDN; the Next proxy turned a slow file into a 504. */
                      <Image
                        src={row.thumbUrl}
                        alt=""
                        fill
                        unoptimized
                        /* The first file is above the fold and was measured as the largest paint. */
                        priority={index === 0}
                        className="object-cover"
                      />
                    )}
                  </div>
                </Skeleton>
                <figcaption className="flex flex-col gap-1 text-xs leading-snug text-muted">
                  {row.caption === null ? null : (
                    <Skeleton loading={loading} placeholder={SAMPLE.caption}>
                      <p className="line-clamp-3 text-sm leading-snug text-ink">{row.caption}</p>
                    </Skeleton>
                  )}
                  <div>
                    {/* A Commons author field is sometimes a whole note; the file page keeps the full text. */}
                    <Skeleton loading={loading} placeholder={SAMPLE.author}>
                      <span className="line-clamp-2" title={row.author ?? undefined}>
                        {row.author ?? "автор не указан"}
                      </span>
                    </Skeleton>
                    <Skeleton loading={loading} placeholder={`${SAMPLE.license} · страница файла`}>
                      <span className="block">
                        {row.license ?? "лицензия не указана"} ·{" "}
                        {row.filePageUrl === null ? (
                          <span className="underline underline-offset-2">страница файла</span>
                        ) : (
                          <a
                            href={row.filePageUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="underline underline-offset-2 transition-colors ease-snappy hover:text-accent"
                          >
                            страница файла
                          </a>
                        )}
                      </span>
                    </Skeleton>
                  </div>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
