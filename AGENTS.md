# AGENTS.md

Instructions for AI agents working in this repository.

## 1. Get approval before acting

1. Before starting any task, state what you are going to do and wait for explicit approval from the project owner.
2. Do not expand an approved task on your own initiative. If you spot an adjacent problem, propose it separately instead of fixing it silently.
3. A correction from the owner applies to the current work only. It is not a signal to continue with the next step.
4. Do not run destructive or state-changing commands (installs, deletes, history rewrites) without approval.

## 2. Commits

1. Never commit on your own initiative: propose the message and the file set, then wait for the owner's approval.
2. Commit messages are in English, capitalized, and list plainly what was done.
3. No prefixes such as `chore:`, `feat:`, `fix:`, `docs:` and no emoji.
   - `Add project plan and AI work log`
   - `Add database schema and reset script`
4. One commit = one subtask. Never mix unrelated changes.
5. Only changes that belong to the subtask go into the commit.

## 3. Documentation

1. All repository text is in English: code comments, documentation, the plan and AI work history.
2. The plan and stage statuses live in `docs/plan.md`. Update statuses there when a stage is closed.
3. AI work history lives in `docs/ai-history/`. Files are numbered by stage and named in ASCII: `01-planning.md`, `02-foundation.md`, `03-sources.md`.
4. Documents record accepted decisions and results only. Do not describe considered or rejected options.

## 4. Security

1. No keys, tokens, passwords or personal data in the repository. Only `.env.example` is committed.

## 5. Facts

1. Never invent a fact: a name, a translation, a number, an identifier, a file path, an API response, a library behaviour or a command output.
2. Verify every claim against its source before writing it: send the request, read the code, open the documentation, run the test.
3. Take proper names from the source of truth instead of translating them by feel. For Wikimedia projects that is the Wikidata label and the Wikipedia article title in that language.
4. If a fact is unknown or cannot be checked, ask the owner instead of filling the gap with an assumption.
5. When a check is impossible and the owner is not available, say so and label the statement as unverified instead of presenting it as known.
6. Record how a fact was checked — a command, a request with a date, a test name, a documentation section. The decision log and the AI history are built on this.
7. Correct a wrong fact everywhere it appears, not only where it was noticed.
