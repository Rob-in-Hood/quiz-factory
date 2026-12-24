# AI work history · Part 6 — adaptation (2026-12-23)

Project: Quiz Factory — a working prototype.
Format: check → result → decision. No keys or personal data are stored.

## 1. Task

Stage M4 from `docs/plan.md`: the adaptation parameters with defaults and bounds, the player signal, the `/adaptation` screen with the effect block and the change log, and the adaptation reset.

## 2. Subtasks and commits

| Subtask | Branch (PR) | Commits (2026-12-23) |
|---|---|---|
| Parameters and signal | `adaptation-signals` (#20) | `38f6f05` `lib/adapt/state.ts` with scopes, keys, defaults, bounds and writes; `77d777a` one loop driven by the player, `lib/adapt/signals.ts`, `lib/db/adaptation-events.ts`, `readAttemptAccuracy`; merged `edc8f0a` |
| `/adaptation` screen | `adaptation-log` (#21) | `f24d87d` page, `components/adaptation/*`, `lib/adapt/summary.ts`, `formatSigned` and `formatTimestamp`; `f40617d` trailing newlines; merged `4524f6d` |
| Reset | `adaptation-reset` (#23) | `3f9e0ab` `lib/adapt/reset.ts`, `app/adaptation/actions.ts`, `components/adaptation/reset-control.tsx`; merged `7cc749d` |
| Snapshot refresh | `fixtures-refresh` (#22) | `18ab33c` `data/fixtures/ru.wikipedia.json` rebuilt for the 22 December ranking; merged `b99b8ca` |

The stage branch `adaptation` was merged by PR #19 (`448b6b8`).

## 3. What the stage does

- `lib/adapt/state.ts`: `ADAPTATION_PARAMS` (scope, key, default, bounds), `readAdaptationParams`, `readAdaptationValue`, `writeAdaptationValue`; reading clamps a stored value to its bounds, a missing row keeps its default and a row of an unknown parameter is ignored on read; a write clamps, upserts one row and returns the effective before and after.
- `lib/adapt/signals.ts`: `signalAttemptAccuracy` recalculates `difficulty_bias` from the average accuracy of all stored attempts and appends one `adaptation_events` row when the value moved (`reason: attempt_accuracy`, `trigger: player`, payload with the attempt id, the average and the attempt count); `finishAttemptAction` calls it after `recordAttempt`, in one transaction.
- `lib/adapt/summary.ts`: `targetEffect` — the target of a new attempt (`ability_start` plus `difficulty_bias`, kept on the 1..3 scale) and its direction against the ability start.
- `lib/adapt/reset.ts`: `resetAdaptation` deletes the stored rows of the four known `global` parameters and logs `manual_reset` for every parameter that moved; `app/adaptation/actions.ts` exposes the action.
- `lib/adaptation.ts` (`loadAdaptation`) and `lib/db/adaptation-events.ts` (`saveAdaptationEvent`, `listAdaptationEvents` — newest first with the later id on top, limit `ADAPTATION_EVENTS.limit = 50`).
- Screens: `app/adaptation/page.tsx`, `components/adaptation/parameters-panel.tsx`, `effect-panel.tsx`, `event-log.tsx`, `reset-control.tsx`, `adaptation-labels.ts`; links to the screen sit in the feed footer and on the result screen.

## 4. Decisions

- Adaptation keeps one loop, driven by the player: the answers move the difficulty of the next question, and the accuracy of finished attempts moves `difficulty_bias`. The table of parameters and their change rules is in `docs/plan.md` §6.4 and in `README.md`.
- The four global parameters (`ability_start` 2 with bounds 1..3, `step_up` +1, `step_down` −1, `difficulty_bias` 0 with bounds −1..+1) are described once in `lib/adapt/state.ts`, so the player loop, the screen and the reset share one description; clamping on read and write keeps a hand-edited database inside the bounds.
- The signal writes a value only when it moved, and the log row keeps the attempt that caused it; an unchanged bias leaves no row.
- The screen reads one view: the stored parameters and the newest 50 rows of the log. The effect block prints the target of a new attempt in words against the ability start — lowered, raised or equal; a log row prints its parameter, before → after, the time in UTC, the reason, the trigger and the attempt details of its payload.
- Reset deletes the stored rows of the four global parameters, so a reset state equals a fresh database, and logs one row per parameter that actually moved; a parameter already at its initial value logs nothing, a stored initial value is removed without a row, and rows of another scope stay. The toast names whether anything moved. Full `pnpm reset` removes the database and the cache.

## 5. Checks

| Check | Result |
|---|---|
| `pnpm test` (2026-12-24) | 421 tests in 45 files green; this stage: `adapt/state.test.ts` 11, `adapt/signals.test.ts` 6, `adapt/summary.test.ts` 6, `adapt/reset.test.ts` 6, `adaptation.test.ts` 2, `db/adaptation-events.test.ts` 7 |
| Parameters, 2026-12-23 | `lib/adapt/state.test.ts` 11 tests: the defaults of an empty table, stored values, a row of another scope ignored, clamping on read and write, an upsert that keeps one row and moves `updated_at`, an unknown parameter and a non-finite value; 396 tests green; `pnpm exec tsc --noEmit` exit 0; `pnpm build` passes |
| Signal, 2026-12-23 | `lib/adapt/signals.test.ts` 6 tests: no attempts, the average below 40%, above 80%, a return to 0 between the bounds, the 40% and 80% bounds themselves, an unchanged bias; 396 tests green; `tsc --noEmit` exit 0; `pnpm build` passes |
| Screen, 2026-12-23 | `lib/db/adaptation-events.test.ts` 6, `lib/adapt/summary.test.ts` 6, `lib/adaptation.test.ts` 2, `lib/format.test.ts` 4 added (414 tests in 44 files); `pnpm exec tsc --noEmit` exit 0; `pnpm build` passes (`/adaptation` 530 B, 106 kB First Load JS); live check with `DATA_MODE=fixtures LLM_PROVIDER=rules`: a fresh database showed the defaults, «Целевая сложность совпадает со стартом: 2» and the empty log; a playthrough of «Что это за тема?» with 0% accuracy moved `difficulty_bias` to −1 and showed «Целевая сложность снижена до 1» and one row «Смещение сложности 0 → −1», «23 декабря 2026, 17:19 UTC · средняя точность попыток · игрок», «попытка №1 · средняя точность 0% · всего попыток: 1»; «Адаптация →» showed in the feed footer and on the result screen; `scrollWidth = innerWidth = 360` |
| Reset, 2026-12-23 | `lib/adapt/reset.test.ts` 6 tests (fresh database, deleting moved values with their events, an initial value logged nothing, a stored default removed without a row, earlier log rows kept, another scope left alone), `lib/db/adaptation-events.test.ts` 1 added (421 tests in 45 files); `pnpm exec tsc --noEmit` exit 0; `pnpm build` passes (`/adaptation` 1.08 kB, 110 kB First Load JS); live check: «Разминка» of «Зимнее солнцестояние» with 1 of 5 correct moved the bias to −1; «Сбросить адаптацию» showed «Адаптация сброшена», «Целевая сложность совпадает со стартом: 2» and the row «−1 → 0 · ручной сброс · сброс»; the database held no `adaptation_state` rows, 2 events and the attempt; a reload kept it; a second press showed «Параметры уже на начальных значениях» and added no row; `scrollWidth = innerWidth = 360` |

## 6. Stage state

M4 acceptance checked on 2026-12-23: after playthroughs whose average accuracy leaves the 40–80% band the log holds entries with reasons, `/adaptation` shows the parameters, their effect in words and the log, and reset returns every parameter to its initial value and is logged too. The facts above come from `docs/plan.md` §2 rows 62–66, from `git log` and from `git show --stat`.
