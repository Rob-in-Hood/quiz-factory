# AGENTS.md

Instructions for AI agents working in this repository.

## 1. Get approval before acting

1. Before starting any task, state what you are going to do and wait for explicit approval from the project owner.
2. Do not expand an approved task on your own initiative. If you spot an adjacent problem, propose it separately instead of fixing it silently.
3. A correction from the owner applies to the current work only. It is not a signal to continue with the next step.
4. Do not run destructive or state-changing commands (installs, deletes, history rewrites) without approval.

## 2. Commits

1. Commit messages are in English, capitalized, and list plainly what was done.
2. No prefixes such as `chore:`, `feat:`, `fix:`, `docs:` and no emoji.
   - `Add project plan and AI work log`
   - `Add database schema and reset script`
3. One commit = one subtask. Never mix unrelated changes.
4. Only changes that belong to the subtask go into the commit.

## 3. Documentation

1. All repository text is in English: code comments, documentation, the plan and AI work history.
2. The plan and stage statuses live in `docs/plan.md`. Update statuses there when a stage is closed.
3. AI work history lives in `docs/ai-history/`. Files are numbered by stage and named in ASCII: `01-planning.md`, `02-foundation.md`, `03-sources.md`.
4. Documents record accepted decisions and results only. Do not describe considered or rejected options.

## 4. Security

1. No keys, tokens, passwords or personal data in the repository. Only `.env.example` is committed.
