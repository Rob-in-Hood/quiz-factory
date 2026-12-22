import { describe, expect, it } from "vitest";
import { getSetting, listSettings, setSetting } from "./settings";
import { useTestDatabase } from "./test-support";

useTestDatabase();

describe("settings", () => {
  it("returns nothing for a key that was never set", () => {
    expect(getSetting("feed_refreshed_at:ru.wikipedia")).toBeUndefined();
  });

  it("stores a value and updates it in place", () => {
    setSetting("llm_provider", "pollinations");
    setSetting("llm_provider", "rules");

    expect(getSetting("llm_provider")).toBe("rules");
    expect(Object.keys(listSettings())).toEqual(["llm_provider"]);
  });

  it("lists the settings in key order", () => {
    setSetting("llm_provider", "rules");
    setSetting("data_mode", "fixtures");

    expect(listSettings()).toEqual({ data_mode: "fixtures", llm_provider: "rules" });
  });
});
