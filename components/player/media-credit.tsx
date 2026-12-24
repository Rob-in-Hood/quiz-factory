import type { PlayerMedia } from "../../lib/player";

/** Автор, лицензия и страница файла: подпись появляется, когда ответ дан, и никогда раньше. */
export function MediaCredit({ media }: { media: PlayerMedia }) {
  return (
    <figcaption className="flex max-w-md flex-col gap-1 text-xs leading-snug text-muted">
      {media.caption ? <p className="text-sm leading-snug text-ink">{media.caption}</p> : null}
      <div>
        {/* Поле автора на Викискладе иногда — целая заметка; полный текст хранит страница файла. */}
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
