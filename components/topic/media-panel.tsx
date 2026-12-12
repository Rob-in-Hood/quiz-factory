import Image from "next/image";
import type { TopicMedia } from "../../lib/db/repo";
import { Panel } from "../ui/panel";

/** Files with their credit: the licence and the author travel with the image, not in a footer. */
export function MediaPanel({ media }: { media: readonly TopicMedia[] }) {
  return (
    <Panel as="section" className="flex flex-col gap-4 p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="font-secondary text-2xl leading-tight font-medium text-ink">Изображения</h2>
        <p className="text-sm leading-relaxed text-muted">
          Файлы с Викисклада: автор и лицензия взяты из описания файла.
        </p>
      </div>

      {media.length === 0 ? (
        <p className="text-sm leading-relaxed text-muted">
          У темы нет файлов с указанной лицензией — вопросы построятся на тексте статьи.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {media.map((file, index) => (
            <li key={file.id}>
              <figure className="flex flex-col gap-2">
                <div className="relative aspect-[4/3] overflow-hidden rounded-ticket bg-inset">
                  {/* The wiki serves a sized thumb from its own CDN; the Next proxy turned a slow file into a 504. */}
                  <Image
                    src={file.thumbUrl}
                    alt=""
                    fill
                    unoptimized
                    /* The first file is above the fold and was measured as the largest paint. */
                    priority={index === 0}
                    className="object-cover"
                  />
                </div>
                <figcaption className="flex flex-col gap-1 text-xs leading-snug text-muted">
                  {file.caption ? (
                    <p className="line-clamp-3 text-sm leading-snug text-ink">{file.caption}</p>
                  ) : null}
                  <div>
                    {/* A Commons author field is sometimes a whole note; the file page keeps the full text. */}
                    <span className="line-clamp-2" title={file.author ?? undefined}>
                      {file.author ?? "автор не указан"}
                    </span>
                    <span className="block">
                      {file.license ?? "лицензия не указана"} ·{" "}
                      <a
                        href={file.filePageUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="underline underline-offset-2 transition-colors ease-snappy hover:text-accent"
                      >
                        страница файла
                      </a>
                    </span>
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
