import { describe, expect, it } from "vitest";
import { sparklineGeometry } from "./sparkline";

describe("sparklineGeometry", () => {
  it("returns nothing for an empty series", () => {
    expect(sparklineGeometry([], 120, 32)).toEqual({ line: "", area: "" });
  });

  it("puts the highest day on the top edge and the lowest on the bottom", () => {
    expect(sparklineGeometry([0, 10], 100, 20).line).toBe("M 0,20 L 100,0");
  });

  it("spreads the days evenly along the width", () => {
    expect(sparklineGeometry([0, 5, 10], 100, 20).line).toBe("M 0,20 L 50,10 L 100,0");
  });

  it("draws equal days through the middle", () => {
    expect(sparklineGeometry([5, 5], 100, 20).line).toBe("M 0,10 L 100,10");
  });

  it("centres a single day", () => {
    expect(sparklineGeometry([7], 100, 20).line).toBe("M 50,10");
  });

  it("closes the area along the bottom edge", () => {
    expect(sparklineGeometry([0, 10], 100, 20).area).toBe("M 0,20 L 100,0 L 100,20 L 0,20 Z");
  });
});
