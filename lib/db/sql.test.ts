import { describe, expect, it } from "vitest";
import { asNullableNumber, asNullableText, asNumber, asProvider, transaction } from "./sql";
import { topic, useTestDatabase } from "./test-support";
import { listTopics, saveFeed } from "./topics";

useTestDatabase();

describe("transaction", () => {
  it("rolls a nested snapshot back with the caller's transaction", () => {
    saveFeed("ru.wikipedia", [topic("Тема")]);

    expect(() =>
      transaction(() => {
        saveFeed("ru.wikipedia", [topic("Другая")]);
        throw new Error("boom");
      }),
    ).toThrow("boom");

    expect(listTopics().map((entry) => entry.title)).toEqual(["Тема"]);
  });
});

describe("column readers", () => {
  it("reads a number stored as text and rejects anything else", () => {
    expect(asNumber("42")).toBe(42);
    expect(() => asNumber("4x")).toThrow(TypeError);
    expect(() => asNumber("")).toThrow(TypeError);
  });

  it("keeps a missing nullable column as null", () => {
    expect(asNullableText(null)).toBeNull();
    expect(asNullableNumber(undefined)).toBeNull();
  });

  it("rejects a provider outside the list", () => {
    expect(asProvider("rules")).toBe("rules");
    expect(() => asProvider("openai")).toThrow(TypeError);
  });
});
