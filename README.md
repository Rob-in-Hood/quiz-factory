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
| `pnpm test` | runs vitest: trend math, media mapping, request policy |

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

## Project layout

```
app/                   screens (App Router), global styles and the app icon
lib/consts.ts          paths, User-Agent, endpoints, request, trend and media rules
lib/types.ts           domain types shared by the layers
lib/db/                schema.sql, client.ts (connection), repo.ts (queries)
lib/sources/           Wikipedia and Commons: requests, cache, media mapping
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
- `pnpm test` covers the source layer only: the trend, the media mapping and the request policy. Scoring and adaptation suites arrive with M3–M4.
- Wikipedia and Commons requests live in `lib/sources/`, but the feed still shows a placeholder and nothing calls them yet. Pollinations requests, `data/fixtures/` and the offline mode arrive with the rest of M1–M2.
- The demo runs locally only; no public deployment is required or provided.

## Documentation

- [`docs/plan.md`](docs/plan.md) — requirements, decision log, data model, core logic, stages M0–M5, verification scenario, risks.
- [`docs/ai-history/`](docs/ai-history/) — AI work history, one file per stage.
