import type { PlayerMedia } from "../../lib/player";

/** Author, licence and the file page: the credit appears once the answer is in, never before. */
export function MediaCredit({ media }: { media: PlayerMedia }) {
  return (
    <figcaption className="flex max-w-md flex-col gap-1 text-xs leading-snug text-muted">
      {media.caption ? <p className="text-sm leading-snug text-ink">{media.caption}</p> : null}
      <div>
        {/* A Commons author field is sometimes a whole note; the file page keeps the full text. */}
        <span className="line-clamp-2" title={media.author ?? undefined}>
          {media.author ?? "автор не указан"}
        </span>
        <span className="block">
          {media.license ?? "лицензия не указана"} ·{" "}
          <a
            href={media.filePageUrl}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2 transition-colors ease-snappy hover:text-accent"
          >
            страница файла
          </a>
        </span>
      </div>
    </figcaption>
  );
}
