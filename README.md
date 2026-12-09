# Quiz Factory

Prototype of a quiz factory: popular topics from real sources, five generated quizzes per topic, three question mechanics, and adaptation driven by editor and player actions.

Current stage: **M1 — sources and popularity** (in progress). The stages, decisions and acceptance criteria live in [`docs/plan.md`](docs/plan.md).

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
| `pnpm test` | runs vitest: trend math, popularity scoring, media mapping, request policy, error mapping, toast store |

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

## Data

| Path | Contents | Tracked in git |
|---|---|---|
| `data/quiz-factory.db` | SQLite database: topics, sources, media, facts, quizzes, questions, attempts, adaptation state | no |
| `data/cache/` | cached responses of external services | no |
| `data/fixtures/` | offline snapshot for the demo | yes, once it is added in M1 |

`pnpm reset` removes the database with its `-wal`, `-shm` and `-journal` files together with `data/cache/`, and leaves `data/fixtures/` untouched. The database is recreated on the next start of the app, so run the reset while the server is stopped.

The database records its schema version in `PRAGMA user_version` (currently `1`). When a build expects another version, the app stops on start, names the database file and asks for `pnpm reset` instead of running against an outdated schema.

## Errors

Nothing fails silently:

- a server action returns `ActionResult<T>` instead of throwing, and `runAction()` writes the original error to the console with its label;
- `toAppError()` turns any failure — a Wikimedia error, SQLite, invalid input, an expired session, an unknown exception — into a short Russian message without stacks or status codes;
- an action failure becomes a toast; a retryable one carries a «Повторить» button, and a failed retry is reported instead of being swallowed;
- a page failure becomes an error panel (`app/error.tsx`, `app/global-error.tsx`), a missing route becomes `app/not-found.tsx`;
- errors stay on screen until dismissed, success and info fade out; `useToast()` outside the provider throws instead of doing nothing.

Interface copy is Russian (`lang="ru"`); code comments, documentation and commit messages stay English.

## Project layout

```
app/                   screens (App Router), global styles, error and not-found panels
components/toast/      toast provider, viewport and store
lib/consts.ts          paths, User-Agent, endpoints, request, trend, media and toast rules
lib/types.ts           domain types shared by the layers
lib/errors.ts          AppError, ActionResult, toAppError, runAction
lib/db/                schema.sql, client.ts (connection), repo.ts (queries)
lib/sources/           Wikipedia and Commons: requests, cache, media mapping
lib/popularity.ts      popularity score and its weighted terms
public/fonts/          self-hosted Inter and Playfair Display, no requests to Google Fonts
scripts/               reset.mjs
instrumentation.ts     creates the database on server start
data/                  database, cache, fixtures (created on first run)
docs/                  plan.md and the AI work history
```

Visual language: warm paper background, serif headings, one terracotta accent. Tokens live in the `@theme` block of `app/globals.css` and are used as ordinary utilities (`bg-paper`, `text-accent`, `font-primary`, `font-secondary`, `rounded-ticket`, `ease-snappy`). The base layer sets the paper background, ink text and the body font once, so screens do not repeat them on the body element.

## Known limitations

- `node:sqlite` is experimental in Node 22, so the server and the scripts print `ExperimentalWarning: SQLite is an experimental feature and might change at any time`. The warning is expected and nothing is broken.
- There is no migration tooling: a change in `lib/db/schema.sql` also bumps `SCHEMA_VERSION` in `lib/db/client.ts`, and an existing database has to be recreated with `pnpm reset`.
- Only the foundation exists: the feed is a placeholder screen. Topic sources, generation, editor, player and adaptation arrive in M1–M4, so the parts of the plan that describe them are a specification of the work in progress, not a description of the current state.
- `pnpm test` covers the source layer, the popularity formula and the error plumbing: the trend, the popularity terms, the media mapping, the request policy, the error mapping and the toast store. Scoring and adaptation suites arrive with M3–M4.
- There is no authentication yet, so the `auth` branch of the error mapping is ready but not produced by anything.
- Wikipedia and Commons requests live in `lib/sources/`, but the feed still shows a placeholder and nothing calls them yet. Pollinations requests, `data/fixtures/` and the offline mode arrive with the rest of M1–M2.
- The demo runs locally only; no public deployment is required or provided.

## Documentation

- [`docs/plan.md`](docs/plan.md) — requirements, decision log, data model, core logic, stages M0–M5, verification scenario, risks.
- [`docs/ai-history/`](docs/ai-history/) — AI work history, one file per stage.
