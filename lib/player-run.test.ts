import { describe, expect, it, vi } from "vitest";
import { readPlayerRun, savePlayerRun, type PlayerRun, type RunStore } from "./player-run";

const RUN: PlayerRun = {
  quizId: 7,
  answers: [
    { questionId: 1, optionId: 11, targetDifficulty: 2, msSpent: 1200 },
    { questionId: 2, optionId: 22, targetDifficulty: 3, msSpent: 800 },
  ],
};

/** Два метода, нужные прохождению, поверх обычной карты вместо sessionStorage. */
function memoryStore(): RunStore {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

function fixedStore(value: string): RunStore {
  return { getItem: () => value, setItem: () => {} };
}

describe("player run storage", () => {
  it("stores a finished run and reads it back for the same quiz", () => {
    const store = memoryStore();

    expect(savePlayerRun(RUN, store)).toBe(true);
    expect(readPlayerRun(RUN.quizId, store)).toEqual(RUN);
  });

  it("does not hand the run of one quiz to another quiz", () => {
    const store = memoryStore();
    savePlayerRun(RUN, store);

    expect(readPlayerRun(RUN.quizId + 1, store)).toBeNull();
  });

  it("returns null when nothing was stored", () => {
    expect(readPlayerRun(RUN.quizId, memoryStore())).toBeNull();
  });

  it("returns null for a broken entry", () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(readPlayerRun(RUN.quizId, fixedStore("{not json"))).toBeNull();
    } finally {
      quiet.mockRestore();
    }
  });

  it("returns null for an entry of the wrong shape", () => {
    const wrongShape = JSON.stringify({ quizId: RUN.quizId, answers: [{ questionId: 1 }] });

    expect(readPlayerRun(RUN.quizId, fixedStore(wrongShape))).toBeNull();
  });

  it("reports a browser without storage and a store that refuses the write", () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(savePlayerRun(RUN, null)).toBe(false);
      expect(readPlayerRun(RUN.quizId, null)).toBeNull();

      const full: RunStore = {
        getItem: () => null,
        setItem: () => {
          throw new Error("quota exceeded");
        },
      };
      expect(savePlayerRun(RUN, full)).toBe(false);
    } finally {
      quiet.mockRestore();
    }
  });
});
