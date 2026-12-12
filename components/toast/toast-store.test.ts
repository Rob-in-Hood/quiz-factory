import { describe, expect, it } from "vitest";
import { TOAST } from "../../lib/consts";
import { addToast, dismissToast, durationFor, type Toast } from "./toast-store";

const errorInput = { tone: "error" as const, title: "Нет связи", message: "Проверьте интернет" };

describe("durationFor", () => {
  it("keeps errors until dismissed", () => {
    expect(durationFor(errorInput)).toBeNull();
  });

  it("fades success and info out", () => {
    expect(durationFor({ tone: "success", title: "Готово" })).toBe(TOAST.successMs);
    expect(durationFor({ tone: "info", title: "Секунду" })).toBe(TOAST.infoMs);
  });

  it("respects an explicit duration", () => {
    expect(durationFor({ ...errorInput, durationMs: 1_000 })).toBe(1_000);
  });
});

describe("addToast", () => {
  it("appends a toast with an id", () => {
    const toasts = addToast([], errorInput, 1_000, 1);

    expect(toasts).toHaveLength(1);
    expect(toasts[0]).toMatchObject({ id: 1, createdAt: 1_000, ...errorInput });
  });

  it("does not duplicate the same message inside the window", () => {
    const first = addToast([], errorInput, 1_000, 1);

    expect(addToast(first, errorInput, 1_500, 2)).toBe(first);
  });

  it("allows the same message after the window", () => {
    const first = addToast([], errorInput, 1_000, 1);

    expect(addToast(first, errorInput, 1_000 + TOAST.dedupeWindowMs, 2)).toHaveLength(2);
  });

  it("keeps a different message", () => {
    const first = addToast([], errorInput, 1_000, 1);

    expect(addToast(first, { ...errorInput, message: "Другое" }, 1_100, 2)).toHaveLength(2);
  });

  it("drops the oldest toast above the cap", () => {
    let toasts: Toast[] = [];
    for (let index = 0; index < TOAST.max + 2; index += 1) {
      toasts = addToast(toasts, { tone: "info", title: `Тост ${index}` }, 1_000 + index, index + 1);
    }

    expect(toasts).toHaveLength(TOAST.max);
    expect(toasts[0].title).toBe("Тост 2");
  });
});

describe("dismissToast", () => {
  it("removes a single toast", () => {
    const first = addToast([], errorInput, 1_000, 1);
    const both = addToast(first, { tone: "info", title: "Инфо" }, 1_100, 2);

    expect(dismissToast(both, 1).map((toast) => toast.id)).toEqual([2]);
  });
});
