# Quiz Factory

Prototype of a quiz factory: popular topics from real sources, five generated quizzes per topic, three question mechanics, and adaptation driven by the player's answers.

Current stage: **M2 — generation and editor** (not started). M1 — sources and popularity is closed; the stages, decisions and acceptance criteria live in [`docs/plan.md`](docs/plan.md).

## Requirements

- Node ≥ 22.5 — the SQLite driver is `node:sqlite`, which appeared in Node 22.5 (the host runs 22.23.5)
- pnpm 9

## Run

```bash
pnpm install
pnpm dev
```

The app opens at `http://localhost:3000`. Run every command from the repository root: the database path and the schema file are resolved from the working directory.

Production build:

```bash
pnpm build
pnpm start
```

| Command | What it does |
|---|---|
| `pnpm dev` | development server on port 3000 |
| `pnpm build` | production build with type checking |
| `pnpm start` | production server (after `pnpm build`) |
| `pnpm reset` | removes the database and `data/cache/` |
| `pnpm fixtures` | rebuilds `data/fixtures/<project>.json` from the responses a live run left in `data/cache/` |
| `pnpm test` | runs vitest: trend math, media mapping, request policy, fixture mode, error mapping, toast store, migrations, feed rules, topic materials, formatting |

The SQLite database is created automatically when the server starts (`instrumentation.ts`), so a clean checkout needs no extra steps.

## Environment

The only environment file in the repository is `.env.example`; there are no keys or personal data. Copy it to `.env.local` when you need different values:

```bash
cp .env.example .env.local
```

| Variable | Values | Default |
|---|---|---|
| `LLM_PROVIDER` | `pollinations` (public AI, no key), `rules` (instant fallback without network) | `pollinations` |
| `WIKI_PROJECT` | any Wikipedia project, for example `ru.wikipedia` | `ru.wikipedia` |
| `DATA_MODE` | `live` (requests to Wikipedia) or `fixtures` (offline snapshot) | `live` |

Offline demo: set `DATA_MODE=fixtures` (in `.env.local` or the command line) and run the app as usual. The source layer then answers from `data/fixtures/<project>.json` without the network and without `data/cache/`; the snapshot's capture day fixes the ranking and trend window, so the feed and sparkline stay unchanged. Retry is not useful for a missing snapshot or an unsupported `DATA_MODE`: those are reported as a configuration error. Images keep their Wikimedia CDN URLs, so their licence, author and file-page link render offline while the image files themselves need network access. After a live run fills `data/cache/`, `pnpm fixtures` rebuilds the snapshot for `ru.wikipedia` (or pass another `WIKI_PROJECT`).

## Data

| Path | Contents | Tracked in git |
|---|---|---|
| `data/quiz-factory.db` | SQLite database: topics, sources, media, facts, quizzes, questions, attempts, adaptation state | no |
| `data/cache/` | cached responses of external services | no |
| `data/fixtures/` | offline snapshot for the demo (`ru.wikipedia.json`) | yes |

`pnpm reset` removes the database with its `-wal`, `-shm` and `-journal` files together with `data/cache/`, and leaves `data/fixtures/` untouched. The database is recreated on the next start of the app, so run the reset while the server is stopped.

The database records its schema version in `PRAGMA user_version`; the version is the number of files in `lib/db/migrations/`. The schema is a series of numbered steps (`001-initial-schema.sql`, `002-feed-columns.sql`); on start the app applies the steps the database is missing, one transaction per step, and prints which ones ran. A fresh checkout creates the database at the current version, an older one is upgraded in place with its rows kept. An applied step is never edited: `PRAGMA user_version` cannot tell a changed step from the original, so a database that already ran it would silently miss the edit — a schema change is always a new file. A database that holds tables without a version marker, or one created by a newer build, stops on start: the message names the file and asks for `pnpm reset`.

The feed follows the daily ranking of Wikipedia: the cards come in the order of `pageviews/top`, so the wiki itself answers «what is popular today». Each card and the topic page show the same three numbers — views for 7 days, the week-over-week change and the place in the daily ranking. A weighted 0–100 score was tried and removed: its weights had no derivation, and once the ranking set the order it only asked the reader to decode a second, invented metric. Migration `004-drop-popularity.sql` removes its columns.

## Errors

Nothing fails silently:

- a server action returns `ActionResult<T>` instead of throwing, and `runAction()` writes the original error to the console with its label;
- page loads go through the same `runAction()`: a failed feed or topic refresh keeps the screen and becomes an `ErrorPanel` with the mapped title and message; only source failures name the stage «источники» (`RUN_STAGES`), while a config or database failure names no stage;
- `toAppError()` turns any failure — a Wikimedia error, SQLite, invalid input, an expired session, an unknown exception — into a short Russian message without stacks or status codes;
- an action failure becomes a toast; a retryable one carries a «Повторить» button, and a failed retry is reported instead of being swallowed;
- a page failure shows `components/ui/error-panel.tsx`; «Повторить» appears only when the error is retryable and re-runs the load — a missing fixture or a bad `DATA_MODE` offers no retry. `app/error.tsx` and `app/global-error.tsx` remain the last resort for render failures, and a missing route becomes `app/not-found.tsx`;
- errors stay on screen until dismissed, success and info fade out; `useToast()` outside the provider throws instead of doing nothing.

Interface copy is Russian (`lang="ru"`); code comments, documentation and commit messages stay English.

## Project layout

```
app/                   screens (App Router), global styles, error and not-found panels
components/feed/       topic card, sparkline, loading skeleton
components/topic/      the three numbers, sources and media gallery of one topic
components/ui/         Panel (card surface), StatList (labelled values), Skeleton (wraps an element with loading and its placeholder under the sweep), ErrorPanel and RetryButton shared by screens
components/toast/      toast provider, viewport and store
lib/consts.ts          paths, User-Agent, endpoints, feed, request, media and toast rules
lib/types.ts           domain types shared by the layers
lib/errors.ts          AppError, ActionResult, toAppError, runAction
lib/helpers.ts         the text of any thrown value, shared by the layers
lib/db/                migrations/ (numbered .sql steps), migrate.ts, client.ts (connection), repo.ts (queries)
lib/sources/           Wikipedia and Commons: requests, cache, fixtures, shared title keys, media mapping, topic fitness
lib/feed.ts            reads the ranking, applies the rules and stores the snapshot in the ranking order
lib/topic.ts           topic page: reads the sources and the gallery, keeps them in the database
lib/format.ts          how numbers, dates and source links read on screen
lib/sparkline.ts       geometry of the 7-day line
public/fonts/          self-hosted Mulish subsets and Playfair Display, both OFL texts
scripts/               reset.mjs, seed-fixtures.mjs
instrumentation.ts     creates the database and applies migrations on server start
data/                  database, cache, fixtures (created on first run)
docs/                  plan.md and the AI work history
```

Visual language: a warm neutral canvas, white cards kept apart by a soft shadow rather than a border, one sans (Mulish) for text and one serif (Playfair Display) for headings, one terracotta accent. Tokens live in the `@theme` block of `app/globals.css` and are used as ordinary utilities (`bg-canvas`, `bg-surface`, `text-accent`, `bg-accent-strong`, `rounded-card`, `shadow-card`, `font-secondary`, `ease-snappy`). The base layer sets the canvas background, ink text and the body font once, so screens do not repeat them on the body element. Contrast was measured, not guessed: ink 17.7:1, muted 5.4:1, accent 6.0:1 and accent-strong 7.1:1 on white — the hover fill of an accent action; the card itself differs from the canvas by 1.13:1, which is why it carries a shadow.

## Known limitations

- `node:sqlite` is experimental in Node 22, so the server and the scripts print `ExperimentalWarning: SQLite is an experimental feature and might change at any time`. The warning is expected and nothing is broken.
- Migration steps are plain SQL and run inside a transaction, so a step cannot switch foreign keys off. A step that has to rebuild a table needs the manual `CREATE`/`INSERT SELECT`/`DROP`/`RENAME` route in its own file.
- M1 is closed: the feed and the topic page are live and the offline snapshot works. Generation, editor, player and adaptation arrive in M2–M4, so the parts of the plan that describe them are a specification of the work in progress.
- `data/fixtures/ru.wikipedia.json` covers the feed and the topic materials of `ru.wikipedia` for one ranking day. Another `WIKI_PROJECT` needs its own snapshot built by `pnpm fixtures`, and fixture mode keeps Wikimedia CDN image URLs, so with the network off the data renders but the image files do not load.
- The first build of the feed visits Wikipedia: the ranking, then one candidate at a time. Every request goes through one serial gate, and a `429` closes only that host until the moment its `Retry-After` names — nothing is spaced by a guessed interval. Both Wikimedia services answer `429` to a parallel burst — measured `Retry-After: 39` on 2026-12-11 — so the run is deliberately serial. A cold run sends 62 requests in about 14 seconds, and the servers answered `200` to every one of them on 2026-12-11; after that the snapshot lives in the database and the responses are cached (ranking and trend 6 h, extract 24 h, media 7 days).
- The first visit to a topic page asks the wiki for the extract and the gallery (three `imageinfo` chunks at most); the rows are then stored and serve the page for a day, and a refresh that fails keeps them. The period is `TOPIC_PAGE.materialsTtlMs` in `lib/consts.ts`.
- `pnpm test` covers the source layer, the feed rules, the topic materials, the formatting, the migrations and the error plumbing. Scoring and adaptation suites arrive with M3–M4.
- There is no authentication yet, so the `auth` branch of the error mapping is ready but not produced by anything.
- Pollinations requests arrive with M2; the feed itself already uses only real sources.
- The demo runs locally only; no public deployment is required or provided.

## Documentation

- [`docs/plan.md`](docs/plan.md) — requirements, decision log, data model, core logic, stages M0–M5, verification scenario, risks.
- [`docs/ai-history/`](docs/ai-history/) — AI work history, one file per stage.
