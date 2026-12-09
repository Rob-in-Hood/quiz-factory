# AI work history · Part 1 — planning (2026-12-08)

Project: Quiz Factory — a working prototype.
Format: check → result → decision. No keys or personal data are stored.

## 1. Task

A working Quiz Factory prototype: topics from real sources with a popularity indicator, source materials, five automatically created quizzes, three mechanics, a playthrough with a result, an editor that persists edits, and adaptation driven by editor and player actions.

Work started with planning: requirements were turned into verifiable items, decisions with rationale are recorded in `docs/plan.md`.

## 2. Environment and source checks (real requests, not assumptions)

| Check | Result |
|---|---|
| Node / package managers | Node 22.23.5, npm 10.9.9, pnpm 9.1.0, no bun |
| Git | no repository yet |
| npm registry | `200` |
| `pageviews/top/ru.wikipedia/all-access/2026/12/07` | daily ranking with views (main page — 209,390) |
| `pageviews/per-article/.../daily` | per-day dynamics (Moscow: 3,045 → 6,264) |
| `prop=extracts&explaintext` | 70 KB of plain article text |
| `media-list` | article images with scale variants |
| Commons `imageinfo` | thumb URL + `CC BY-SA 3.0` + author |
| Paid LLM keys in the environment | not set |

Conclusion: popularity, text and licensed images are available without keys; generation cannot rely on a paid LLM alone.

## 3. Stack choice

Chosen: **Next.js 15 (App Router) + TypeScript + Tailwind + SQLite** — one process for frontend and backend, server actions, start with a single command.
Versions checked later: `next@15.5.29`, `react@19.3.1`, `tailwindcss@4.3.5`, `zod@4.6.7`, `vitest@5.1.2`. SQLite comes from Node itself through `node:sqlite` (`DatabaseSync`), so no native module has to be compiled; the host runs Node 22.23.5.

## 4. Publicly available AI

| Check | Result |
|---|---|
| Pollinations `text.pollinations.ai` without a key | `GET` with a Russian prompt → correct Russian answer in 382 ms; `GET ?json=true` → valid question schema; `POST /openai` → 200, `gpt-6-luna-classic`, `user_tier: anonymous` |
| One quiz per request | 3.2 KB request / 3.1 KB response, 1,034 tokens, 0.32 s |
| Whole set in a single request | 5.1 KB / 8.2 KB, 2,390 tokens, 10.9 s — response truncated at 1,500 completion tokens, invalid JSON |

Outcome: `pollinations` is the primary provider, `rules` is the instant fallback with no waiting. The anonymous limit is 1 reply per 45 s per IP, otherwise `402 FREE_LIMIT` with `Retry-After`.

## 5. Key project decisions

1. Popularity = `0.5·views + 0.3·trend + 0.2·rank`; the breakdown is printed in the UI.
2. Generation: `pollinations` first, `rules` as an instant fallback, both behind one `QuestionProvider` interface.
3. **Accuracy gate:** the correct answer and every number must appear in the source quote, otherwise the question is dropped. AI rewrites a fact, it never invents one.
4. Three mechanics: multiple choice, guess by image, true or myth.
5. Two adaptation loops: player (difficulty of the next questions) and editor (weights of mechanics and sources); everything is written to `adaptation_events` as before → after and can be reset.
6. Images: only real ones from Wikimedia Commons with license and author, no AI generation.

## 6. Stage result

`docs/plan.md` created — a living plan with requirements, decision log, stack, structure, data model, logic, adaptation, screens, stages M0–M5 with acceptance criteria, verification scenario, risks and project rules.
Next step: M0 — application foundation.
