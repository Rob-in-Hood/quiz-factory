import { describe, expect, it, vi } from "vitest";
import { MEDIA } from "../consts";
import {
  cleanMediaUrl,
  fileTitleKey,
  isUsableMedia,
  leadFileTitle,
  mapMediaItem,
  rankMedia,
  toCommonsTitle,
  topicWords,
  type ImageInfoPage,
} from "./media";
import type { TopicMediaItem } from "../types";

type PageOptions = {
  thumburl?: string | null;
  width?: number | null;
  mime?: string | null;
  missing?: boolean;
  meta?: Record<string, unknown>;
};

function page(title: string, options: PageOptions = {}): ImageInfoPage {
  return {
    title,
    missing: options.missing,
    imageinfo: [
      {
        descriptionurl: `https://commons.wikimedia.org/wiki/${encodeURIComponent(title)}`,
        mime: options.mime === undefined ? "image/jpeg" : options.mime,
        width: options.width === undefined ? 1200 : options.width,
        thumburl:
          options.thumburl === undefined
            ? `https://thumb.wikimedia.org/${encodeURIComponent(title)}?utm_source=commons.wikimedia.org&utm_content=thumbnail`
            : options.thumburl,
        extmetadata: {
          LicenseShortName: { value: "CC BY-SA 3.0" },
          LicenseUrl: { value: "https://creativecommons.org/licenses/by-sa/3.0" },
          Artist: { value: '<a href="//commons.wikimedia.org/wiki/User:X">Commons author</a>' },
          ImageDescription: { value: "Description" },
          ...options.meta,
        },
      },
    ],
  };
}

function item(title: string, caption: string | null = null): TopicMediaItem {
  return {
    fileTitle: title,
    filePageUrl: `https://commons.wikimedia.org/wiki/${encodeURIComponent(title)}`,
    thumbUrl: "https://thumb.wikimedia.org/x.jpg",
    mime: "image/jpeg",
    width: 1200,
    license: "CC BY-SA 3.0",
    licenseUrl: null,
    author: "Commons author",
    caption,
    isLead: false,
  };
}

describe("file titles", () => {
  it("moves a local namespace to File", () => {
    expect(toCommonsTitle("Файл:Photo.jpg")).toBe("File:Photo.jpg");
    expect(toCommonsTitle("File:Photo.jpg")).toBe("File:Photo.jpg");
    expect(toCommonsTitle("Photo.jpg")).toBe("File:Photo.jpg");
  });

  it("keeps a colon inside the file name", () => {
    expect(toCommonsTitle("Файл:Time: 12.00.jpg")).toBe("File:Time: 12.00.jpg");
  });

  it("matches pageimage names to Commons titles", () => {
    expect(leadFileTitle("Lead_portrait.jpg")).toBe("File:Lead_portrait.jpg");
    expect(leadFileTitle("  ")).toBeNull();
    expect(fileTitleKey("File:Lead_portrait.jpg")).toBe(fileTitleKey("File:Lead portrait.jpg"));
  });
});

describe("cleanMediaUrl", () => {
  it("keeps an unparsable URL and says so", () => {
    const spy = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    expect(cleanMediaUrl("/wiki/File:Foo.jpg")).toBe("/wiki/File:Foo.jpg");
    expect(spy).toHaveBeenCalledOnce();
    spy.mockRestore();
  });

  it("removes tracking parameters", () => {
    expect(cleanMediaUrl("https://thumb.wikimedia.org/x.jpg?utm_source=api&width=800")).toBe(
      "https://thumb.wikimedia.org/x.jpg?width=800",
    );
  });
});

describe("mapMediaItem", () => {
  it("reads license, author and a cleaned thumbnail", () => {
    const media = mapMediaItem(page("File:Lead_portrait.jpg"), "File:Lead portrait.jpg");

    expect(media).toMatchObject({
      fileTitle: "File:Lead_portrait.jpg",
      license: "CC BY-SA 3.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/3.0",
      author: "Commons author",
      caption: "Description",
      isLead: true,
    });
    expect(media?.thumbUrl).not.toContain("utm_");
  });

  it("drops a page without a thumbnail or with a missing file", () => {
    expect(mapMediaItem(page("File:No_thumb.jpg", { thumburl: null }))).toBeNull();
    expect(mapMediaItem(page("File:Gone.jpg", { missing: true }))).toBeNull();
  });

  it("keeps null for a thumbnail width without failing", () => {
    const media = mapMediaItem(page("File:No_width.jpg", { width: null }));
    expect(media?.width).toBe(0);
  });

  it("cleans authors and captions", () => {
    const media = mapMediaItem(
      page("File:A.jpg", {
        meta: {
          Artist: {
            value:
              "Unknown author<span style=\"display: none;\">Unknown author</span>",
          },
          ImageDescription: { value: "Congress of <i>1927</i> ." },
        },
      }),
    );

    expect(media?.author).toBe("Unknown author");
    expect(media?.caption).toBe("Congress of 1927.");
  });

  it("removes a template prefix from the author", () => {
    const media = mapMediaItem(
      page("File:B.jpg", { meta: { Artist: { value: "Template:Photo studio" } } }),
    );

    expect(media?.author).toBe("Photo studio");
  });
});

describe("isUsableMedia", () => {
  it("rejects svg, small and unlicensed files", () => {
    expect(isUsableMedia({ ...item("File:Icon.svg"), mime: "image/svg+xml" })).toBe(false);
    expect(isUsableMedia({ ...item("File:Small.jpg"), width: 100 })).toBe(false);
    expect(isUsableMedia({ ...item("File:No_license.jpg"), license: null })).toBe(false);
    expect(isUsableMedia(item("File:Ok.jpg"))).toBe(true);
  });
});

describe("rankMedia", () => {
  const items = [
    item("File:Unrelated.jpg"),
    item("File:Group photo.jpg", "Иосиф Сталин среди делегатов"),
    item("File:Сталин на съезде.jpg"),
    item("File:Lead portrait.jpg"),
  ];

  it("puts the lead first, then names and captions that mention the topic", () => {
    const ranked = rankMedia(items, "Сталин, Иосиф Виссарионович", "File:Lead portrait.jpg");

    expect(ranked.map((entry) => entry.fileTitle)).toEqual([
      "File:Lead portrait.jpg",
      "File:Сталин на съезде.jpg",
      "File:Group photo.jpg",
      "File:Unrelated.jpg",
    ]);
  });

  it("keeps the incoming order for equal ranks", () => {
    const ranked = rankMedia(
      [item("File:B.jpg"), item("File:A.jpg")],
      "Сталин, Иосиф Виссарионович",
      null,
    );

    expect(ranked.map((entry) => entry.fileTitle)).toEqual(["File:B.jpg", "File:A.jpg"]);
  });

  it("builds stems that cover inflection", () => {
    expect(topicWords("Сталин, Иосиф Виссарионович")).toContain("стали");
    expect(topicWords("Иосиф Сталин")).toEqual(["иосиф", "стали"]);
    expect(topicWords("Крым")).not.toContain("крым");
  });
});


describe("media policy", () => {
  it("asks for no more files than one imageinfo chunk holds", () => {
    expect(MEDIA.countWindow).toBeLessThanOrEqual(MEDIA.imageInfoChunk);
  });
});

