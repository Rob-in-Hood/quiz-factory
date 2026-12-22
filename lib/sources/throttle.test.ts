import { afterEach, describe, expect, it } from "vitest";
import { hostOf, parseRetryAfter, refused, resetThrottle, windowEndsAt, withSlot } from "./throttle";

afterEach(() => {
  resetThrottle();
});

describe("throttle", () => {
  it("takes the host from the address", () => {
    expect(hostOf("https://ru.wikipedia.org/w/api.php?x=1")).toBe("ru.wikipedia.org");
    expect(hostOf("https://wikimedia.org/api/rest_v1/metrics")).toBe("wikimedia.org");
    expect(hostOf("not a url")).toBe("not a url");
  });

  it("waits nothing until a host is refused", async () => {
    const started = Date.now();

    await withSlot("ru.wikipedia.org", 5_000, async () => undefined);

    expect(Date.now() - started).toBeLessThan(50);
  });

  it("keeps one request in the slot at a time", async () => {
    let running = 0;
    let peak = 0;
    const work = async () => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      running -= 1;
    };

    await Promise.all([
      withSlot("ru.wikipedia.org", 5_000, work),
      withSlot("commons.wikimedia.org", 5_000, work),
      withSlot("ru.wikipedia.org", 5_000, work),
    ]);

    expect(peak).toBe(1);
  });

  it("holds the host until the moment the server named", async () => {
    refused("ru.wikipedia.org", 60);
    const started = Date.now();

    await withSlot("ru.wikipedia.org", 5_000, async () => undefined);

    expect(Date.now() - started).toBeGreaterThanOrEqual(50);
  });

  it("stops waiting at the caller's patience, not earlier than the server asked", async () => {
    refused("commons.wikimedia.org", 200);
    const started = Date.now();

    await withSlot("commons.wikimedia.org", 20, async () => undefined);

    expect(Date.now() - started).toBeLessThan(200);
    expect(windowEndsAt("commons.wikimedia.org")).toBeGreaterThan(Date.now());
  });

  it("keeps another host free", async () => {
    refused("ru.wikipedia.org", 5_000);
    const started = Date.now();

    await withSlot("commons.wikimedia.org", 5_000, async () => undefined);

    expect(Date.now() - started).toBeLessThan(50);
  });
});

describe("parseRetryAfter", () => {
  it("reads seconds and an HTTP date and ignores unusable values", () => {
    expect(parseRetryAfter("37")).toBe(37_000);
    expect(parseRetryAfter("0")).toBe(0);
    expect(parseRetryAfter(null)).toBeUndefined();
    expect(parseRetryAfter("")).toBeUndefined();
    expect(parseRetryAfter("soon")).toBeUndefined();
    expect(parseRetryAfter("-5")).toBeUndefined();

    const date = new Date(Date.now() + 30_000).toUTCString();
    const parsed = parseRetryAfter(date);
    expect(parsed).toBeGreaterThanOrEqual(28_000);
    expect(parsed).toBeLessThanOrEqual(30_000);
  });
});
