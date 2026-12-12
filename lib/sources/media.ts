import { z } from "zod";
import { MEDIA } from "../consts";
import type { TopicMediaItem } from "../types";

const TRACKING_PARAM = /^utm_/;

/** `extmetadata` comes as HTML; pages that do not fit are dropped one by one, not as a batch. */
export const imageInfoSchema = z.object({
  query: z.object({
    pages: z.array(
      z.object({
        title: z.string(),
        missing: z.boolean().optional(),
        imageinfo: z
          .array(
            z.object({
              url: z.string().nullish(),
              descriptionurl: z.string().nullish(),
              mime: z.string().nullish(),
              width: z.number().nullish(),
              thumburl: z.string().nullish(),
              thumbwidth: z.number().nullish(),
              extmetadata: z.record(z.string(), z.unknown()).nullish(),
            }),
          )
          .optional(),
      }),
    ),
  }),
});

export type ImageInfoPage = z.infer<typeof imageInfoSchema>["query"]["pages"][number];

/** Underscores and case differ between `pageimage`, `prop=images` and Commons titles. */
export function fileTitleKey(title: string): string {
  return title.replaceAll("_", " ").replace(/\s+/g, " ").trim().toLowerCase();
}

/** Wikipedia writes `Файл:Name.jpg`, Commons expects `File:Name.jpg`. */
export function toCommonsTitle(title: string): string {
  const separator = title.indexOf(":");
  return separator === -1 ? `File:${title}` : `File:${title.slice(separator + 1)}`;
}

export function mapMediaItem(
  page: ImageInfoPage,
  leadTitle: string | null = null,
): TopicMediaItem | null {
  const info = page.imageinfo?.[0];
  if (page.missing || !info) return null;

  const thumbUrl = info.thumburl ? cleanMediaUrl(info.thumburl) : null;
  const filePageUrl = info.descriptionurl ? cleanMediaUrl(info.descriptionurl) : null;
  if (!thumbUrl || !filePageUrl || !info.mime) return null;

  const meta = info.extmetadata;
  const licenseUrl = textValue(meta?.LicenseUrl);

  return {
    fileTitle: page.title,
    filePageUrl,
    thumbUrl,
    mime: info.mime,
    width: info.width ?? 0,
    license: textValue(meta?.LicenseShortName) ?? null,
    licenseUrl: licenseUrl ? cleanMediaUrl(licenseUrl) : null,
    author: cleanAuthor(textValue(meta?.Artist)),
    caption: cleanCaption(textValue(meta?.ImageDescription)),
    isLead: leadTitle !== null && fileTitleKey(page.title) === fileTitleKey(leadTitle),
  };
}

export function isUsableMedia(
  item: TopicMediaItem,
): item is TopicMediaItem & { license: string } {
  return MEDIA.mimeTypes.includes(item.mime) && item.width >= MEDIA.minWidth && item.license !== null;
}

/** Lead first, then files and captions that name the topic, then the rest in the API order. */
export function rankMedia(
  items: TopicMediaItem[],
  topicTitle: string,
  leadTitle: string | null,
): TopicMediaItem[] {
  const words = topicWords(topicTitle);
  const leadKey = leadTitle ? fileTitleKey(leadTitle) : null;

  return items
    .map((item, index) => ({ item, index, rank: mediaRank(item, words, leadKey) }))
    .sort((left, right) => left.rank - right.rank || left.index - right.index)
    .map(({ item }) => item);
}

function mediaRank(item: TopicMediaItem, words: string[], leadKey: string | null): number {
  if (leadKey !== null && fileTitleKey(item.fileTitle) === leadKey) return 0;
  if (matchesTopic(item.fileTitle.toLowerCase(), words)) return 1;
  if (item.caption && matchesTopic(item.caption.toLowerCase(), words)) return 2;
  return 3;
}

function matchesTopic(text: string, words: string[]): boolean {
  return words.some((word) => text.includes(word));
}

/** Crude stems: «Сталин» matches «Сталина» and «Сталиным». */
export function topicWords(title: string): string[] {
  const words = title
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= MEDIA.topicWord.minLength);

  return [...new Set(words)]
    .slice(0, MEDIA.topicWord.limit)
    .map((word) => word.slice(0, MEDIA.topicWord.stemLength));
}

/** Commons thumbnails carry `utm_*` parameters; dropping them keeps stored URLs stable. */
export function cleanMediaUrl(url: string): string {
  if (!URL.canParse(url)) {
    console.warn(`[media] URL kept as is, it cannot be parsed: ${url}`);
    return url;
  }

  const parsed = new URL(url);
  for (const name of [...parsed.searchParams.keys()]) {
    if (TRACKING_PARAM.test(name)) parsed.searchParams.delete(name);
  }
  return parsed.toString();
}

function textValue(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim() !== "") return value;
  if (typeof value === "number") return String(value);
  if (value && typeof value === "object" && "value" in value) {
    return textValue((value as { value: unknown }).value);
  }
  return undefined;
}

function plainText(value: string | undefined): string | null {
  if (!value) return null;

  const text = decodeEntities(value.replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .replace(/\s+([.,;:!?)\]])/g, "$1")
    .replace(/\(\s+/g, "(")
    .trim();

  return text === "" ? null : text;
}

function truncate(text: string, limit: number): string {
  return text.length > limit ? `${text.slice(0, limit - 1).trimEnd()}…` : text;
}

/** Handles `Template:Name`, hidden repeated authors and boilerplate tails. */
function cleanAuthor(value: string | undefined): string | null {
  const text = plainText(value);
  if (!text) return null;

  const withoutTemplate = text.replace(/^(?:Template|Шаблон):\s*/u, "");
  const repeated = /^(.{1,120}?)\s+\1$/u.exec(withoutTemplate.slice(0, MEDIA.authorLimit * 2));
  return truncate(repeated ? repeated[1] : withoutTemplate, MEDIA.authorLimit);
}

function cleanCaption(value: string | undefined): string | null {
  const text = plainText(value);
  return text ? truncate(text, MEDIA.captionLimit) : null;
}

const NAMED_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'",
  "&nbsp;": " ",
};

function decodeEntities(value: string): string {
  return value
    .replace(/&(?:amp|lt|gt|quot|apos|nbsp);/g, (entity) => NAMED_ENTITIES[entity] ?? entity)
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)));
}

/** `pageimage` returns a bare file name; the lead file has to survive the candidate window. */
export function leadFileTitle(name: string | null | undefined): string | null {
  const trimmed = name?.trim();
  return trimmed ? toCommonsTitle(`File:${trimmed}`) : null;
}

export function isCandidateFile(title: string): boolean {
  return /\.(jpe?g|png|webp)$/i.test(title);
}
