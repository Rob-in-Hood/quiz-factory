import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  GENERATION_ERROR_REASONS,
  QUIZ_VALIDATION_ISSUES,
  RUN_STAGES,
  type WikimediaErrorKind,
} from "./consts";
import { QuizReadinessError } from "./editor";
import { GenerationError } from "./generate/error";
import { runAction, toAppError } from "./errors";
import { FixtureError } from "./sources/fixtures";
import { WikimediaError } from "./sources/wikimedia";

function wikiError(
  kind: WikimediaErrorKind,
  extra: { status?: number; retryable?: boolean; retryAfterMs?: number } = {},
) {
  return new WikimediaError("test", {
    url: "https://example.test",
    kind,
    retryable: extra.retryable ?? true,
    status: extra.status,
    retryAfterMs: extra.retryAfterMs,
  });
}

describe("toAppError", () => {
  it("turns a timeout into a retryable message", () => {
    expect(toAppError(wikiError("timeout"))).toMatchObject({
      kind: "timeout",
      retryable: true,
    });
  });

  it("asks to wait after too many requests", () => {
    const error = toAppError(wikiError("http", { status: 429, retryAfterMs: 45_000 }));

    expect(error).toMatchObject({ title: "Слишком много запросов", retryable: true });
    expect(error.message).toContain("45");
  });

  it("reports a missing article as not found", () => {
    expect(toAppError(wikiError("missing", { retryable: false }))).toMatchObject({
      kind: "notFound",
      retryable: false,
    });
  });

  it("does not retry an unexpected response", () => {
    expect(toAppError(wikiError("schema"))).toMatchObject({
      title: "Неожиданный ответ источника",
      retryable: false,
    });
  });

  it("explains a broken cache with the reset command", () => {
    expect(toAppError(wikiError("cache")).message).toContain("pnpm reset");
  });

  it("explains WIKI_PROJECT in a non-retryable config error without a stage", () => {
    const error = toAppError(wikiError("config", { retryable: false }));

    expect(error).toMatchObject({
      kind: "config",
      title: "Ошибка в настройках",
      retryable: false,
    });
    expect(error.message).toContain("WIKI_PROJECT");
    expect(error.message).not.toContain("DATA_MODE");
    expect(error.stage).toBeUndefined();
  });

  it("names the sources stage only for a source failure", () => {
    expect(toAppError(wikiError("timeout")).stage).toBe(RUN_STAGES.sources);
    expect(toAppError(wikiError("http", { status: 404 })).stage).toBe(RUN_STAGES.sources);
  });

  it("maps a fixture error to a non-retryable snapshot message", () => {
    const error = toAppError(new FixtureError("bad snapshot", "schema"));

    expect(error).toMatchObject({
      kind: "config",
      title: "Снимок фикстур повреждён",
      retryable: false,
    });
    expect(error.stage).toBeUndefined();
    expect(error.message).not.toContain("Википедия");
  });

  it("maps a fixture config error to DATA_MODE guidance", () => {
    const error = toAppError(new FixtureError("bad mode", "config"));

    expect(error).toMatchObject({ kind: "config", title: "Ошибка в настройках", retryable: false });
    expect(error.message).toContain("DATA_MODE");
  });

  it("maps a unique violation to a conflict", () => {
    const error = Object.assign(new Error("UNIQUE constraint failed: topics.id"), {
      code: "ERR_SQLITE_ERROR",
    });

    expect(toAppError(error)).toMatchObject({ kind: "conflict", retryable: false });
  });

  it("maps other database failures to storage", () => {
    const error = Object.assign(new Error("disk I/O error"), { code: "ERR_SQLITE_ERROR" });

    expect(toAppError(error)).toMatchObject({ kind: "storage", retryable: true });
  });

  it("maps an expired session to auth", () => {
    expect(toAppError(Object.assign(new Error("gone"), { code: "UNAUTHORIZED" }))).toMatchObject({
      kind: "auth",
      retryable: false,
    });
  });

  it("maps invalid input to validation", () => {
    const result = z.object({ title: z.string() }).safeParse({});
    if (result.success) throw new Error("expected the parse to fail");

    expect(toAppError(result.error)).toMatchObject({ kind: "validation", retryable: false });
  });

  it("falls back to a generic message", () => {
    expect(toAppError("boom")).toMatchObject({ kind: "unknown", retryable: true });
  });

  it("never leaks the original error text", () => {
    const error = toAppError(new Error("SQLITE_INTERNAL at lib/db/client.ts:42"));

    expect(error.message).not.toContain("client.ts");
    expect(error.title.length).toBeGreaterThan(0);
  });
});

describe("generation failures", () => {
  it("names the facts stage when the article is too short", () => {
    const error = toAppError(
      new GenerationError(GENERATION_ERROR_REASONS.shortText, { stage: RUN_STAGES.facts }),
    );

    expect(error).toMatchObject({
      title: "Мало материала для вопросов",
      stage: RUN_STAGES.facts,
      retryable: false,
    });
  });

  it("names the quiz that came out empty and offers a retry", () => {
    const error = toAppError(
      new GenerationError(GENERATION_ERROR_REASONS.noQuestions, {
        stage: RUN_STAGES.questions,
        subject: "Разминка",
      }),
    );

    expect(error).toMatchObject({
      title: "Не удалось собрать вопросы",
      stage: RUN_STAGES.questions,
      retryable: true,
    });
    expect(error.message).toContain("«Разминка»");
  });

  it("explains LLM_PROVIDER as a config error without a stage", () => {
    const error = toAppError(new GenerationError(GENERATION_ERROR_REASONS.provider, { stage: null }));

    expect(error).toMatchObject({
      kind: "config",
      title: "Ошибка в настройках",
      retryable: false,
    });
    expect(error.stage).toBeUndefined();
    expect(error.message).toContain("LLM_PROVIDER");
  });

  it("keeps the media stage of a question without a gallery file", () => {
    const error = toAppError(
      new GenerationError(GENERATION_ERROR_REASONS.mediaMissing, {
        stage: RUN_STAGES.media,
        subject: "Что это за тема?",
      }),
    );

    expect(error).toMatchObject({ stage: RUN_STAGES.media });
    expect(error.message).toContain("галерее");
  });
});

describe("readiness failures", () => {
  it("explains why a quiz cannot be marked ready", () => {
    const error = toAppError(
      new QuizReadinessError([{ code: QUIZ_VALIDATION_ISSUES.fewQuestions }]),
    );

    expect(error).toMatchObject({
      kind: "validation",
      title: "Викторина пока не готова к публикации",
      retryable: false,
    });
    expect(error.message).toContain("трёх вопросов");
    expect(error.stage).toBeUndefined();
  });
});

describe("runAction", () => {
  it("returns data on success", async () => {
    await expect(runAction("test", async () => 42)).resolves.toEqual({ ok: true, data: 42 });
  });

  it("logs the original error and returns a message", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const result = await runAction("refresh topics", async () => {
      throw wikiError("network");
    });

    expect(result).toMatchObject({ ok: false, error: { kind: "network" } });
    expect(spy).toHaveBeenCalledOnce();
    spy.mockRestore();
  });
});
