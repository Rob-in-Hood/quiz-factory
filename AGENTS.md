# AGENTS.md

Instructions for AI agents working in this repository.

Working rules live in the global `~/.agents/AGENTS.md`: approval before acting, no commits or pushes without asking, and no guessing a fact. This file adds what is specific to the project.

## 1. Commits

1. Commit messages are in English, capitalized, and list plainly what was done.
2. No prefixes such as `chore:`, `feat:`, `fix:`, `docs:` and no emoji.
   - `Add project plan and AI work log`
   - `Add database schema and reset script`
3. One commit = one subtask. Never mix unrelated changes.
4. Only changes that belong to the subtask go into the commit.

## 2. Documentation

1. The README and code comments are in Russian; the plan, the AI work history and this file stay in English.
2. The plan and stage statuses live in `docs/plan.md`. Update statuses there when a stage is closed.
3. AI work history lives in `docs/ai-history/`. Files are numbered by stage and named in ASCII: `01-planning.md`, `02-foundation.md`, `03-sources.md`.
4. Documents record accepted decisions and results only. Do not describe considered or rejected options.
5. The decision log and the AI work history record how a fact was checked, not only the result.

## 3. Names

1. Take proper names from the source of truth instead of translating them by feel: for Wikimedia projects that is the Wikidata label and the Wikipedia article title in that language.

## 4. Security

1. No keys, tokens, passwords or personal data in the repository. Only `.env.example` is committed.
