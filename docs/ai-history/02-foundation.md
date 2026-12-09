# AI work history · Part 2 — foundation (2026-12-09)

Project: Quiz Factory — a working prototype.
Format: check → result → decision. No keys or personal data are stored.

## 1. Task

Stage M0 from `docs/plan.md`: dependencies and configuration, Tailwind 4 with design tokens, the SQLite schema and connection, automatic database creation on start, `pnpm reset`, the repository setup and the README skeleton.

## 2. Environment checks

| Check | Result |
|---|---|
| Node / pnpm | Node 22.23.5, pnpm 9.1.0 |
| `tailwindcss` and `@tailwindcss/postcss` | 4.3.5 in `node_modules`, both used by the build |
| `@types/node` | 22.20.7, ships `sqlite.d.ts` |
| `node:sqlite` identifiers | `before`, `after`, `key` and `trigger` are accepted as column names without quoting |
| `node:sqlite` warning | `ExperimentalWarning: SQLite is an experimental feature` on every start |
| First commit | `8b8aadc` |

## 3. Tailwind 4 and design tokens

- `app/globals.css`: `@import "tailwindcss";` followed by `@theme` with the editorial palette (`paper`, `paper-raised`, `ink`, `muted`, `rule`, `accent`, `accent-soft`), semantic fonts `--font-primary` (Inter) and `--font-secondary` (Playfair Display), `--radius-ticket: 0.375rem` and `--ease-snappy`.
- Fonts are self-hosted in `public/fonts/`: `inter-variable.woff2` (352,240 bytes) and `playfair-display-variable.ttf` (300,724 bytes). Both are full variable files with Latin and Cyrillic and are declared with two `@font-face` rules, so the app makes no request to Google Fonts at runtime.
- `app/layout.tsx` uses `bg-paper font-primary text-ink`; `app/page.tsx` is a placeholder feed without stage labels or arbitrary values where a built-in utility exists.
- Check in the browser: `bg-paper` → `rgb(247, 242, 232)`, `text-accent` → `rgb(168, 67, 42)`, `bg-paper-raised` → `rgb(255, 253, 248)`, `border-rule` → `rgb(222, 214, 199)`, `rounded-ticket` → `6px`, `tracking-widest` → `1.2px`; both faces report `loaded`; Cyrillic widths differ from the fallbacks (Inter 1531.05 against monospace 1800, Playfair Display 1568.3 against Georgia 1415.33), so the glyphs come from the webfonts. At 360 px `scrollWidth` equals `innerWidth`.

## 4. Database

- `lib/db/schema.sql`: the 14 tables of plan §5 with `CHECK` constraints for every enumeration, `FOREIGN KEY ... ON DELETE CASCADE/SET NULL`, `UNIQUE (project, wiki_title)` for an idempotent topic refresh, and indexes for foreign keys and popularity.
- `lib/db/client.ts`: `openDatabase(file?)`, the `getDb()` singleton, `closeDb()` and `resolveDbPath()`; creates `data/`, opens with `enableForeignKeyConstraints: true` and `timeout: 5000`, sets `journal_mode = WAL` and applies the schema on every open (all statements use `IF NOT EXISTS`).
- `lib/db/repo.ts`: `transaction()` with `BEGIN/COMMIT/ROLLBACK`, settings (`getSetting`, `setSetting`, `listSettings`), topics (`listTopics`, `getTopic`, `upsertTopic`, which updates by `(project, wiki_title)`) and mappers that validate the values SQLite returns, including `breakdown_json`.
- Check with a temporary vitest suite (7 tests, all passed): all 14 tables exist, a topic round-trips with typed fields, a repeated upsert updates instead of duplicating, settings are stored and read, a failed transaction rolls back, `FOREIGN KEY` and `CHECK` violations throw, and data survives closing and reopening the database. The file was 151,552 bytes with `journal_mode = wal`, `foreign_keys = 1` and 14 tables. The suite was removed after the check.

## 5. Database lifecycle

- `instrumentation.ts` calls `getDb()` when the server starts and logs `[db] SQLite ready at <path>`.
- `scripts/reset.mjs` (`pnpm reset`) removes the database together with `-wal`, `-shm`, `-journal` and `data/cache/`, prints what was removed, and reports `Nothing to remove` on a second run.
- Check: `pnpm dev` and `pnpm start` both create the database and answer `200`; `pnpm build` leaves `data/` empty; after `pnpm reset` the next start creates the database again.

## 6. Debugging

1. `instrumentation.ts` with an early return for other runtimes produced `UnhandledSchemeError: Reading from "node:fs" is not handled by plugins` while the edge variant was compiled. Result: the check `process.env.NEXT_RUNTIME === "nodejs"` with the import inside the branch removes the error in both development and build.
2. A `next build` in the same directory while `next dev` was running left the development server answering `500`, because both use `.next`. Result: builds run with the development server stopped, and the server is restarted afterwards.
3. The development console showed `A tree hydrated but some attributes ... didn't match` with `data-bybit-*` attributes on `<html>`. Check: a clean browser and the production build report no error, while injecting the same attributes before hydration reproduces the warning. Decision: the attributes come from a wallet extension, so no `suppressHydrationWarning` is added and the cause stays visible.
4. `GET /favicon.ico` answered `404` because the app had no icon. Result: `app/icon.svg` makes Next emit `<link rel="icon" type="image/svg+xml">`, and the request disappears.

## 7. Stage result

M0 acceptance checked: `pnpm install && pnpm dev` opens the placeholder feed, the database is created automatically, and `pnpm reset` removes it. The README skeleton covers run, data and limitations. Next stage: M1 — sources and popularity.
