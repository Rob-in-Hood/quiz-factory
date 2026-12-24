# AI work history · Part 7 — polish and handover (2026-12-24)

Project: Quiz Factory — a working prototype.
Format: check → result → decision. No keys or personal data are stored.

## 1. Task

Stage M5 from `docs/plan.md`: the 360 px layout and contrast, skeletons, error screens and empty states on every screen, the test suite, screenshots, the README and this work history.

## 2. Subtasks and commits

| Subtask | Branch (PR) | Commits (2026-12-24) |
|---|---|---|
| Contrast and 360 px | `polish-screen-states` (#25) | `507d7d2` contrast and layout audit, `--color-accent-strong` hover; `e81e784` quiz list with uniform rows and explicit actions; `66ea525` `Skeleton` wrapper instead of separate skeleton screens; merged `8b419f7` |
| Tests and screenshots | `polish-tests-screenshots` (#26) | `ad6da79` the test suite item closed; `0b1f0c1` screenshots at 1280 and 360 px; `620652a` the screenshots item closed; merged `fc5adbb` |
| README | `polish-readme` (#27) | `3e2e0e5` the README rewritten in Russian, code comments translated, the language mentions removed from `docs/plan.md`; merged `d1a6c7f` |
| AI work history | `polish-ai-history` | this file and parts 4–6; the language rule in `AGENTS.md` |
| Shared class sets | `polish-shared-classes` | `a7669d3` `PageShell` and `Eyebrow`, action utilities in `globals.css`; the plan item closed |
| Clean clone scenario | `polish-shared-classes` | the §9 scenario walked end to end on a clean clone; M5 closed |

## 3. What the stage does

- Contrast and width: an unanswered option of the player keeps `text-muted` on the card instead of `opacity-70`, and an accent action darkens to `--color-accent-strong` (`#973a22`) on hover; a browser audit re-reads every text node with its effective background on every screen at 360 and 1280 px.
- Quiz list (`components/topic/quiz-sets-panel.tsx`): one row per quiz with the readiness mark, the meta line (difficulty, question count, provider), a pencil icon and the explicit actions «Редактировать» and «Играть →».
- Skeletons: `Skeleton` in `components/ui/` wraps an ordinary element with `loading` and its `placeholder`; the six `*-skeleton.tsx` files and `PendingSet` left; the sweep is `--color-skeleton` (`#dedbd6`) with `--animate-shimmer` and its keyframes in `@theme`, and `motion-reduce:animate-none motion-reduce:bg-none`. The `Suspense` boundary sits inside the page after the row check, so an unknown id still answers `404`.
- Tests: `pnpm test` covers the feed rules, generation, scoring, the player, attempts, adaptation, the migrations and the error mapping — 421 tests in 45 files.
- Screenshots: `docs/screenshots/` carries 12 screens at 1280 and 360 px.
- README: the full README in Russian — run, verification, data, logic, external services, limitations, adaptation parameters with their initial values and change rules, where state lives and how to reset it; the plan item was marked closed in the same commit.
- Code comments: the comments of the application, the tests, the scripts, the configs, `globals.css`, `.env.example` and the five SQL migrations were rewritten in Russian in `3e2e0e5` (126 files); the code itself did not change — a diff filter over the non-comment lines found one changed line, a trailing comment after code in `lib/sources/wikimedia.ts`. In the same commit the language mentions were removed from `docs/plan.md`.
- Language rule: `AGENTS.md` §2.1 now states that the README and code comments are in Russian, while the plan, the AI work history and `AGENTS.md` itself stay in English.
- Shared class sets: `PageShell` carries the common column and outer padding (`mx-auto flex min-h-dvh w-full flex-col px-4 py-10 sm:px-8`), and a page passes its width, gap and `sm:py-16` classes through `className`; `Eyebrow` replaces the eleven identical section labels; `Panel` keeps only the card surface, with padding and flex classes from `className`; `action-primary`, `action-secondary`, `link-inline` and `link-muted` are `@utility` rules in `globals.css`, one rule per set, built with `@apply`. The quiz row links that differ (`EDIT_LINK`, `PLAY_LINK` in `components/topic/quiz-sets-panel.tsx`) stay local.

## 4. Decisions

- A measured audit decides contrast, not a guess: a text node is checked against its effective background, so a token change cannot pass silently; the hover colour is a separate token inside the terracotta palette.
- A screen is one component for both states, taking `loading` and passing `placeholder` where a value is data; the wrapper keeps the element's own markup and classes, so the room is the element's real size and the copy keeps the element's own type.
- A boundary of `Suspense` sits inside the page after the row check: a `loading.tsx` would stream before `notFound()` and turn an unknown id from `404` into `200`.
- `docs/plan.md` and `docs/ai-history/` stay in English; the README and the code comments are Russian.
- A repeated block becomes a component when the markup itself repeats (`PageShell`, `Eyebrow`), and a `@utility` when the same look sits on different elements — a `<button>` or a `<Link>`, with or without `disabled`, next to its own layout classes.
- The page shell and the card take width, gap and padding classes through `className`: page sizes differ, and a card's padding and flex classes differ per block, so typed props would need a variant for every screen.

## 5. Checks

| Check | Result |
|---|---|
| Contrast and 360 px, 2026-12-23 | a browser audit in a copy with `DATA_MODE=fixtures LLM_PROVIDER=rules` and a fresh database over `/`, `/topics/[id]` (a ready set and a set stopped at the facts stage), `/editor/[quizId]`, `/play/[quizId]` before and after a right and a wrong answer, `/play/[quizId]/result` empty and with a stored run, `/adaptation` and a missing page, at 360 and 1280 px: `scrollWidth = innerWidth`, no element crossed the viewport, every visible text node met its threshold; computed hover on «Сгенерировать 5 викторин» and «Играть →»: `rgb(151, 58, 34)` at opacity 1, 7.13:1; the toast at 360 px spans 16–344 px with 17.68:1 and 5.37:1; 421 tests in 45 files green, `tsc --noEmit` exit 0, `pnpm build` exit 0 |
| Skeletons, 2026-12-24 | `pnpm test` 421 tests in 45 files green; `pnpm exec tsc --noEmit` exit 0; `pnpm build` exit 0 in an isolated copy (`/adaptation` 1.13 kB, `/editor/[quizId]` 4.06 kB, `/play/[quizId]` 4.15 kB, `/play/[quizId]/result` 5.82 kB, `/topics/[id]` 3.66 kB, 102 kB shared First Load JS); the built CSS carries `.animate-shimmer`, `@keyframes shimmer` and the `prefers-reduced-motion: reduce` rules; `#dedbd6` is 1.38:1 on a card and 1.23:1 on the canvas; `/topics/999`, `/editor/999`, `/editor/abc`, `/play/999`, `/play/999/result`, `/play/abc/result` answered `404` and `/`, `/topics/11`, `/editor/1`, `/play/1`, `/play/1/result`, `/adaptation` answered `200`; a click on «Адаптация →» showed the skeleton at 22 ms and the screen at 323 ms, «Редактировать» at 30 ms and 339 ms, «Играть →» at 29 ms and 331 ms |
| Screenshots, 2026-12-24 | 24 files in `docs/screenshots/`: 12 screens at 1280 and 360 px |
| README and comments, 2026-12-24 | `pnpm exec tsc --noEmit` exit 0, `pnpm test` 421 tests in 45 files green, `pnpm build` exit 0; a diff filter over the changed lines of the code found no non-comment change except one trailing comment |
| AI work history, 2026-12-24 | `pnpm test` 421 tests in 45 files green; the parts were written from `docs/plan.md` §2 rows 54–70, `git log` and `git show --stat`; the files of `docs/ai-history/` follow the stage numbering |
| Shared class sets, 2026-12-24 | `pnpm exec tsc --noEmit` exit 0, `pnpm test` 421 tests in 45 files green, `pnpm build` exit 0 (103 kB shared First Load JS); built CSS carries `.action-primary` with `:hover{background-color:var(--color-accent-strong)}` and `:disabled{opacity:.6}`, `.action-secondary` with `:hover{border-color:var(--color-accent)}`, `.link-inline` and `.link-muted`; a running copy with `DATA_MODE=fixtures LLM_PROVIDER=rules` served `/`, `/adaptation`, `/topics/30`, `/editor/1`, `/play/1`, `/play/1/result` with `200` and `/nope` with `404`; computed hover on «Сбросить адаптацию» `rgb(151, 58, 34)` at `8px 16px`, radius 6 px, 14 px, weight 600; `/` main `max-width 1152px`, `row-gap 48px`, eyebrow 12 px uppercase, letter-spacing 1.2 px, `rgb(168, 67, 42)`; `/nope` `justify-content: center`, `row-gap 24px`, `max-width 768px`; `scrollWidth = innerWidth = 360` at 360 px on `/` and `/nope` |
| §9 scenario on a clean clone, 2026-12-24 | `git clone` of `polish-shared-classes` into `/tmp/qf-clone` (`8d3e22c`), `pnpm install --frozen-lockfile`, `pnpm test` 421 tests in 45 files green, `pnpm dev` with `DATA_MODE=fixtures LLM_PROVIDER=rules` on port 3222 and an empty database (`[db] applied migrations 1, 2, 3, 4, 5`); the feed showed 12 topics, the first card «Хенриксен, Лэнс» with 35 631 views, ×69,8 trend and rank 5; `/topics/1` and `/topics/2` stopped at the facts stage (`short_text`) with «Этап: факты», «Повторить» and «← Выбрать другую тему»; `/topics/11` «Зимнее солнцестояние» generated five quizzes — «Что это за тема?», «Разминка», «Цифры и даты», «Верно или миф», «Хардкор», 5 questions each, provider `rules`, 52 facts; «Разминка» played twice with 0% accuracy, the second run showed the edit «[правка]» in question 1 and the option «Солнце [правка]»; `/editor/2` saved the edit («Вопрос сохранён», `state: edited`) and marked the quiz ready («Викторина готова к публикации»), a reload kept both; `/adaptation` showed «Целевая сложность снижена до 1», the four parameters and the row «Смещение сложности 0 → −1 · средняя точность попыток · игрок · попытка №1 · средняя точность 0% · всего попыток: 1»; «Сбросить адаптацию» showed «Адаптация сброшена», «Целевая сложность совпадает со стартом: 2» and the row «−1 → 0 · ручной сброс · сброс»; the database after the walk: two attempts (`quiz_id 2, score 0, total 5, accuracy 0, final_difficulty 1`), `attempt_answers` of attempt 1 with `difficulty_at` 2, 1, 1, 1, 1, `adaptation_state` empty, `generation_runs` with `sources ok → facts ok → questions ok ×5 → media ok` for topic 11 and `sources ok → facts failed (short_text)` for topics 1 and 2; the network log held only Wikimedia CDN image files and no request to the Wikipedia, Commons or Pollinations APIs |

## 6. Stage state

M5 is `☑`: every item of `docs/plan.md` §8 is closed, the keys and personal-data check is recorded in §7, and the §9 scenario was walked end to end on a clean clone on 2026-12-24 (the row above). Stages M0–M5 are closed.

## 7. Secrets and personal data (2026-12-24)

The M5 check over the tracked files and the whole history:

| Check | Command | Result |
|---|---|---|
| Files that could hold secrets | `git ls-files \| grep -Ei '(^|/)\.env\|secret\|credential\|\.pem$\|\.key$\|id_rsa\|tsbuildinfo\|\.db\|data/cache\|node_modules\|coverage'` | only `.env.example` among 210 tracked files |
| Environment files in the worktree | `ls -la .env*` | `.env.example` only; `.gitignore` covers `.env`, `.env.local` and `.env.*.local` |
| Contents of `.env.example` | `cat .env.example` | `LLM_PROVIDER`, `WIKI_PROJECT` and `DATA_MODE` with their defaults; no keys or tokens |
| Credential patterns in tracked files | `git grep -nIE '(api[_-]?key\|apikey\|secret\|passw(or)?d\|passwd\|bearer\|access[_-]?token\|auth[_-]?token\|private key\|BEGIN [A-Z ]*PRIVATE KEY\|AKIA[0-9A-Z]{16}\|ghp_[A-Za-z0-9]{20,}\|xox[baprs]-\|sk-[A-Za-z0-9]{16,})'` | one match, the rule in `AGENTS.md` §4 |
| The same patterns in the whole history | `git log --all -p` (18.6 MB) through the same pattern | only the `AGENTS.md` rule lines |
| Email addresses in tracked files | `git grep -nIE '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}'` | none; `data/fixtures/ru.wikipedia.json` holds six Flickr-style identifiers from the Commons metadata (`42310076@N04`), not addresses |
| Email addresses in the history content | the same pattern over `git log --all -p`, commit headers excluded | none |
| Local home paths | `git grep -nI '/home/'` | none |
| Long random-looking literals | `git grep -nIE '[A-Za-z0-9+/]{40,}={0,2}'`, lockfile, fixtures and binaries excluded | none |
| Screenshots | `strings docs/screenshots/*.png` searched for `/home/`, email addresses and secret words | none |
| Commit identity | `git log --format='%ae%n%ce' \| sort -u` | the owner's own address on the working commits and the GitHub no-reply address of the merge commits; that is commit metadata, not repository content |

The User-Agent in `lib/consts.ts` carries the public repository URL with no contact address. The snapshot in `data/fixtures/ru.wikipedia.json` carries Commons author names, which are the attribution the licence requires.

Result: no keys, tokens, passwords or personal data in the repository content; the only personal value is the owner's own commit identity in git metadata.
