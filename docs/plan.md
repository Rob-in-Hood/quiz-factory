# Development plan: Quiz Factory

> Living document. The main reference for every task.
> Rule: update the statuses in §8 after each closed stage.

- **Updated:** 2026-12-24
- **Current stage:** M5 — polish and handover (done); stages M0–M5 are closed
- **Legend:** `☐` not started · `◐` in progress · `☑` done

---

## 1. Requirements → verifiable outcome

| # | Requirement | How we cover it |
|---|---|---|
| 1 | Topics and materials from real sources, with a popularity indicator | Wikipedia: `pageviews/top` (daily ranking) + `pageviews/per-article` (7-day trend) + `extracts` + `images` with `imageinfo` on Commons; popularity is the three numbers the wiki publishes — views, trend, rank — and the feed keeps the wiki's own order |
| 2 | Editor picks a topic and sees the source materials | Topic page: sources with links, media with license and author, extracted facts |
| 3 | Five different quizzes generated automatically for the topic | Five set strategies (§6.3), generated in one run by a single button |
| 4 | Text and media, at least two mechanics | Three mechanics: multiple choice, guess by image, true or myth |
| 5 | Play any quiz, see the result, keep the link between questions and sources | Player and result screen; every question carries `source_id` and a supporting quote |
| 6 | Editor fixes questions and answers; edits and readiness are saved | Question editor, states `generated / edited / ready to publish`, readiness validation |
| 7 | Adaptation driven by editor or player actions | One loop, driven by the player: answers move the difficulty of the next question, and the accuracy across finished attempts moves `difficulty_bias`; `/adaptation` shows the parameters, their effect and the change log |

**Core logic:** explain why a topic is popular (1); fact and image sources must be verifiable (2); on generation or media failure show the error and allow a retry (3); keep adaptation parameters, show their effect, never change verified facts without the editor (4); traceability from topic to source to question (5, 6); distinguish creation, editing and readiness, and name the stage that failed (7).

## 2. Decision log

| Decision | Why | Verified by |
|---|---|---|
| Next.js 15.5.29 (App Router) + React 19 + TypeScript | One process for frontend and backend, server actions, `pnpm dev` is all a reviewer needs | `npm view next@15 version` → `15.5.29`; peer deps allow `react ^19.0.0` |
| Tailwind 4.3.5 | Fast responsive layout without a third-party UI kit; v4 has no `tailwind.config.js` — tokens live in CSS via `@theme`, build via `@tailwindcss/postcss` | Tailwind v4 documentation, §3.1 |
| Fonts: Mulish (body and UI) + Playfair Display (headings), both OFL and self-hosted; Mulish as four woff2 subsets, Playfair as one static woff2 at weight 500 — a full glyph set, so no `unicode-range` — both licence texts in `public/fonts/` | the body needed a face with identity — Inter is correct but anonymous, the default look of every Tailwind product — while the headings keep the editorial serif the brief asks for. Mulish holds its weight at 12–14 px, where Raleway in the same specimen did not; Playfair runs only at 20 px and above, so its high-contrast strokes never carry small text | four-family specimen on the real feed at 1280 px on 2026-12-11 (Inter, Manrope, Mulish, Raleway at the same sizes and text); `document.fonts.check` → `true` for both faces; computed styles: `h1`/`h2`/`h3` → Playfair Display, `p`/`dd` → Mulish; Playfair measured 143.89 px for «Сталин» against Georgia's 125, so Cyrillic comes from the file; Mulish subsets total 94 KB against 352 KB for the single Inter file |
| SQLite through the built-in `node:sqlite` (`DatabaseSync`) | Edits and state must survive restarts; plain SQL is transparent for a reviewer; no native module to compile on the host | Node 22.23.5 runs `node:sqlite` with SQLite 3.54.1; `next build` with a page importing `node:sqlite` compiled and prerendered; typed by `@types/node@22.20.7` |
| zod 4.6.7 + vitest 5.1.2 | Validation of AI JSON, tests for the feed rules, scoring and adaptation | registry |
| Sources: `ru.wikipedia` + Wikimedia Commons | Without keys it provides popularity, text, and images with license and author | 5 live requests on 2026-12-08 |
| Popularity is the wiki's own indicator: the feed keeps the daily ranking order, and the screens show views, trend and rank | the ranking is the wiki's answer to «what is popular today», while a sum with weights 0.5 / 0.3 / 0.2 had no derivation and replaced an official order with an invented one; the weights also asked a reader to decode a second metric | live `pageviews/top` for 2026-12-10 returns `article`, `views` and `rank` per row and nothing else; `lib/db/repo.test.ts` covers the feed order; `lib/popularity.ts` and its 11 tests were removed together with migration `004-drop-popularity.sql` |
| Generation: `pollinations` primary, `rules` as instant fallback | AI gives natural wording, rules guarantee operation without network and without quota; the reviewer needs no subscription | Measured: one quiz = 3.2 KB request / 3.1 KB response, 1,034 tokens, 0.32 s. Anonymous tier limit is 1 request / 45 s per IP, responses truncate at 1,500 completion tokens |
| Images: only real ones from Wikimedia Commons | The brief requires verifiable image sources | `CC BY-SA 3.0` license and author from `imageinfo` |
| Media: `prop=images` on the article plus `imageinfo` on Commons | `prop=media-list` answers `Unrecognized value for parameter "prop"` on both `ru.wikipedia` and `commons`; `imageinfo` returns the license, the author and the file page | live requests on 2026-12-09: «Сталин, Иосиф Виссарионович» → 50 image files, 15 candidates, 14 usable with `Public domain`, `CC BY-SA 3.0`, `CC BY-SA 3.0 de` and `CC BY-SA 4.0` |
| Media order: the lead file first, then files and captions that name the topic | `prop=images` answers in alphabetical order, so a fixed candidate window put the portrait on position 47 of 50 and never fetched it | the article portrait is first with licence and author, a file whose name contains «Сталин» is second |
| Trend: `has_baseline` next to `trend_pct`, missing days counted as zero | a new article has no previous week, and «+0%» would read as «no change» | `computeTrend` tests: three days of data → `hasBaseline: false`; a gap day stays a zero, the window does not shift |
| Retries: the server's `Retry-After` is taken as it is, and the caller's patience bounds the wait; a schema mismatch is not retried | `Retry-After` may ask for an hour while a render cannot wait, and the same body would come back; a background step can pass a larger patience | tests: an hour stays an hour, patience stops the wait, one malformed page → one request |
| Errors: one `AppError` shape, `ActionResult` from server actions, toasts and error panels, plain copy for the user | every failure has to be visible to a reviewer, and status codes mean nothing to them | `pnpm build` green; tests: the mapping covers source, database, validation, auth and unknown failures, the toast store dedupes and caps |
| `lib/consts.ts` and `lib/types.ts` stay free of Node imports | client components read the same constants and types; `node:path` in `consts.ts` broke the client bundle | `pnpm build` compiled after the change |
| Design system: warm-neutral surfaces (`canvas #f4f1ec`, `surface #ffffff`, `inset #f1ede6`), one type scale, 4/8 spacing, 12 px cards separated by a shadow | the earlier palette read as craft paper and did no work: the card differed from the page by 1.06:1 and a bar track by 1.29:1, so only a 1 px border held the layout together, and body text ran at 120 characters per line | measured WCAG contrast on 2026-12-11: ink 17.7:1 and muted 5.4:1 on a card, accent 6.0:1; a card differs from the canvas by 1.13:1, so the shadow carries the separation; 20 px between blocks, 16 px between cards; `scrollWidth = innerWidth = 360` at 360 px |
| A trend above +100 % is printed as a factor (`×22`), below it as a percent, and a drop always as a percent | «+2102 %» in a 20 px stat reads as a defect and buries the views number; «выросла в 22 раза» carries the same fact in a form a reader parses | `lib/format.test.ts`: `21.02 → ×22`, `28.69 → ×29,7`, `1 → +100%`, `−0.72 → −72%`; rendered feed on 2026-12-11 |
| Migrations: numbered `.sql` steps in `lib/db/migrations/`, applied in order of `PRAGMA user_version` by `lib/db/migrate.ts` | More schema changes follow in M2–M5, and a database that already holds the feed must survive them; a file per step keeps every change reviewable and leaves the version marker the project already used. An applied step is never edited — the marker cannot tell a changed step from the original, so a database that already ran it would silently miss the edit; a schema change is always a new file | a fresh database takes steps 1–2; the v1 database in `data/` was upgraded in place by step 2 alone (`[db] applied migrations 2`); `lib/db/migrate.test.ts` covers the gap-free numbering, the upgrade with its rows kept, a database with tables but no version and a database newer than the code |
| Topic fitness: the namespace comes from the `ns` field of the `extracts` response (`0` is an article, and the API resolves aliases such as `ВП:`), then a free name rule drops a `Список_…` / `List of …` aggregator, a landing page and a bare calendar page, then at least one usable file and a lead of at least 200 characters are required; a rejection carries `service_page`, `short_lead` or `no_media`, and `partitionTopics` returns the fitted topics and the rejected ones with the reason. The 800-character rule, which decides whether the material can feed questions, is applied in §6.2 to the full article text | a wiki changes its namespaces and has aliases (22 on `ru.wikipedia`), so a copy of the list in the repository drifts; `ns` arrives in the extract response the feed already fetches, while the ranking still mixes service pages, lists and calendar pages into the feed | live ranking of `ru.wikipedia` for 2026-12-08: 35 of 1000 titles rejected — 19 by the name rule (rank 1 «Заглавная_страница», rank 4 «Список_умерших_в_2026_году», rank 19 «8_декабря») and 16 by `ns` (rank 2 «Служебная:Поиск» with `ns: -1`, «Википедия:Контакты» with `ns: 4`), while the 17 real articles with a colon keep `ns: 0`; `ВП:Контакты` resolves to `Википедия:Контакты` with `ns: 4`; measured leads run 201–2 770 characters against full texts of 3 471–34 126, so an 800-character lead rule would drop «Германика» (lead 371, 1 file) and «Матч за звание чемпиона мира по шахматам 2026» (lead 466, 2 files), while the 200-character guard keeps all nine measured leads; `lib/sources/fitness.test.ts` 35 tests |
| The topic page keeps its sources and gallery in `topic_sources` / `topic_media` and reads the wiki at most once a day (`TOPIC_PAGE.materialsTtlMs`, the extract cache TTL) | the questions of M2 point at a source and a file by id, and the page has to keep working when the wiki does not answer; the feed already paid for one file, so a page visit spends the extract and three `imageinfo` chunks and then reads the database | live «Сталин, Иосиф Виссарионович»: 2 sources and 6 files stored at 22:11:23Z, the next three loads left `fetched_at` unchanged; a failed refresh serves the stored rows and keeps their time; the article source is matched by `kind`, so a rename keeps the row and the facts citing it; the gallery follows the stored `position` (`lib/topic.test.ts`, 10 tests; `lib/db/repo.test.ts`, 17 tests) |
| The feed is ordered by `rank`, and no composite score is computed | the ranking is the wiki's own answer to «what is popular today», and the weighted score existed only to order the feed; once the order came from the ranking the weights had no job left and only asked the reader to decode a second metric | live feed 2026-12-12: places 3, 4, 5, 6, 8, 9, 10, 11, 14, 16, 20, 21; migration `004-drop-popularity.sql` drops `popularity` and `breakdown_json`; 172 tests green |
| Media come to the browser from the Wikimedia CDN (`unoptimized`), not through `next/image` | the optimizer proxies every file with a hard 7-second timeout and answered `504` when the wiki was slow, so the image vanished while its credit stayed; the wiki already returns a sized thumb | measured 2026-12-12: `/_next/image?...w=384` → `504` in 7.00 s twice, while `thumb.wikimedia.org` did not answer in 30 s; the markup carries the CDN URL and the gallery images measure 827–960 px wide (`iiurlwidth: 800`) |
| Offline mode: `DATA_MODE=fixtures` reads `data/fixtures/{project}.json` instead of the network or `data/cache`; `pnpm fixtures` rebuilds the snapshot from the responses a live run left in `data/cache/`. The snapshot's capture day replaces today for the ranking and the trend window. Images stay Wikimedia CDN URLs: the data path works with no network, while the files need the CDN | the reviewer needs a stable demo with no requests and no quota; freezing the day keeps the trend window and sparkline identical to the capture; rewriting image URLs would duplicate binary files and drift from the Commons sources | `lib/sources/fixtures.test.ts` 16 tests: `fetch` is never called, a clean database builds 12 topics from the snapshot, the topic page returns sources and media with a licence and a file page; a clean copy with `DATA_MODE=fixtures` served 12 topics in 102 ms and created no `data/cache/`; `/topics/1` answered `200` with 6 files; production `next start` served the same 12 topics in 72 ms |
| Page-load failures go through `runAction(label, work)` and render `ErrorPanel` with the `AppError` title and message; only source failures carry `stage` from `RUN_STAGES` and show «Этап: источники». Retry appears only when `retryable` is true, the home link is hidden on the feed itself, and `app/error.tsx` / `app/global-error.tsx` remain the last resort for render failures. `WIKI_PROJECT` and `DATA_MODE`/snapshot failures have separate config messages; `FixtureError` is mapped by its reason, so a broken snapshot blames the local file, not Wikipedia | the project already maps and logs failures through `runAction` / `toAppError`; one `RUN_STAGES` object removes magic stage strings, a database or config failure is not a source stage, and fixture or setup problems must not offer a retry that cannot help | `lib/errors.test.ts` 17 tests and `lib/sources/fixtures.test.ts` 16 tests (195 total): stages only for source errors, fixture reasons, broken snapshot without `fetch`, frozen trend day; forced network failure on a clean copy: `h3 «Источник не ответил»`, «Этап: источники», only «Повторить», no «На главную»; `DATA_MODE=offline` showed the config message without stage or buttons |
| Topic screen: one run builds all five quizzes, the wait shows five placeholders, and only the newest set names the failed stage | the pipeline has no per-quiz step to report, so the screen shows the five quizzes it is waiting for and then their statuses from the database; a stage row of `generation_runs` names a topic, not a set, so an older failed set keeps no stage instead of borrowing the newest run's | `lib/topic-quizzes.test.ts` 5 tests, `lib/db/quizzes.test.ts` and `lib/format.test.ts` extended, 316 tests green, `pnpm build` passes; live run on 2026-12-22 in a copy of the repository with `LLM_PROVIDER=rules`: five skeletons and «Собираем пять викторин» while the button waits, then a ready set with five quizzes, counts, provider and readiness, and the facts panel; `scrollWidth = innerWidth = 360` at 360 px |
| Editor: the source quote and its link stay read-only; an editor changes the question wording, the option texts and which option is correct. A real change stamps `state: edited`, `generation_state: edited` and returns readiness to `draft`; a save that changes nothing leaves both untouched. «Ready to publish» passes three checks — at least 3 questions, every question sourced, exactly one correct option — and the action refuses otherwise with a validation error | the quote is the proof a question cites, so an editable quote would let a question drift from its source; a ready mark describes a checked text, so a changed quiz has to be checked again; a no-op save must not erase the difference between created and edited | `lib/editor.test.ts` 5 tests, `lib/editor-quiz.test.ts` 3, `lib/db/quizzes.test.ts` 5 added, `lib/errors.test.ts` 1 added (330 total); `pnpm build` passes (`/editor/[quizId]` 3.39 kB, 117 kB First Load JS); live check in a copy with `DATA_MODE=fixtures LLM_PROVIDER=rules`: a prompt and option edit was saved, a reload kept it, the database showed `questions.state = edited`, `quizzes.generation_state = edited`, `readiness = draft`; the ready mark with two questions was refused with «Викторина пока не готова к публикации»; with three questions it saved and the reload showed «готов к публикации»; editing a ready quiz returned it to draft; `/editor/1` answered `200`, `/editor/999` and `/editor/abc` answered `404`; `scrollWidth = innerWidth = 360` at 360 px |
| Generation starts only on the topic screen: the editor has no regenerate action, and its empty state points to the topic page; the editor changes questions, their options and the readiness mark | the brief asks for five quizzes per topic, editing of questions and answers, readiness and a retry after a failed generation, and the set is the unit the pipeline builds; a button inside one quiz rebuilt the whole set, while the topic screen already names the failed stage and offers Retry | `pnpm test` 384 green, `pnpm build` passes (`/editor/[quizId]` 3.16 kB, 117 kB First Load JS); live check on 2026-12-23 on `/editor/2`: «Готовность к публикации», the three checks, the readiness button and the question cards stay, and «Перегенерировать набор» is gone; `/topics/32` keeps «Сгенерировать 5 викторин» |
| The player shows one question at a time from one read of the quiz: the answer is evaluated in the browser, and the feedback shows the verdict, the correct option, the quote, the source link and the picture credit; the credit of the question picture appears only after the answer; questions keep the stored order and the last «Завершить» shows «Викторина пройдена» with «Сыграть ещё раз» | immediate feedback needs the correct option, the quote and the source at hand, so one read serves the whole run; a caption or a file page of the question picture names the topic, so the credit waits for the answer; the order and the ending stay simple until the adaptive selection and the result screen take those over | `lib/player-quiz.test.ts` 4 tests (order, source link, media credit, null without a file or a quiz), 343 tests green, `pnpm build` passes (`/play/[quizId]` 3.35 kB, 115 kB First Load JS); live check on 2026-12-23 in a copy with `DATA_MODE=fixtures LLM_PROVIDER=rules`: «Играть →» on the topic page led to `/play/1`; «Вопрос 1 из 2» and «Сложность: лёгкая» showed; a wrong option showed «Неверно», «Правильный ответ: …», the quote, the source link, the file credit and «Следующий вопрос»; a correct option showed «Верно»; «Завершить» showed «Викторина пройдена» and «Сыграть ещё раз» returned to question 1; a text quiz and «Верно или миф» rendered without a figure; an empty quiz showed «В викторине нет вопросов»; `/play/999` and `/play/abc` answered `404`; `scrollWidth = innerWidth = 360` at 360 px |
| Player types live in `lib/player.ts` without Node imports, the loader in `lib/player-quiz.ts`; the quiz row on the topic page carries an «Играть →» link next to the editor title link | the client component reads the types, and a Node import in a module the client touches broke the bundle before (`node:path` in `consts.ts`); a screen that lists quizzes has to lead to the player, as it leads to the editor since M2 | `pnpm build` compiled `/play/[quizId]`; the topic page run showed the «Играть →» link on the saved quiz (`/play/1`) |
| Player adaptation loop: the next question is the unused one nearest to the target difficulty. An attempt starts at `ability_start`; two correct answers in a row raise the ability by `step_up` and a mistake lowers it by `step_down`, both restarting the streak; `difficulty_bias` moves the target. The parameters are read from the global scope of `adaptation_state` and a missing row keeps the §6.4 default; the ability, the target and the stored `difficulty_bias` are clamped to their bounds. A generated quiz stores one difficulty for all of its questions, so the order changes only when the questions differ | the player loop is the difficulty target, and the screen runs it from the one read it already has; the streak restarts after a step, so one answer cannot drift the target; the writing of `adaptation_state` stays in M4 | `lib/adapt/select.test.ts` 12 tests and `lib/adapt/state.test.ts` 5 tests, `lib/player-quiz.test.ts` 5 (361 total), `pnpm build` passes (`/play/[quizId]` 3.77 kB, 115 kB First Load JS); live check on 2026-12-23 in a copy with `DATA_MODE=fixtures LLM_PROVIDER=rules` and the five questions of «Хардкор» given difficulties 1, 2, 3, 3, 2: the run asked them in the order 2 → 2 → 3 → 1 → 3 with «Сложность:» medium, medium, hard, easy, hard; a wrong answer on the hard question sent the next one to easy; «Сыграть ещё раз» restarted from the medium question; `/play/1` with equal difficulties kept the stored order; `scrollWidth = innerWidth = 360` at 360 px; the generated quizzes in `data/quiz-factory.db` hold five questions of one difficulty each |
| The result screen at `/play/[quizId]/result` reads the run the player kept in `sessionStorage`: «Завершить» stores `{quizId, answers}` — each answer's option, the target difficulty it was asked at and the time spent — and opens the page; the page scores the run with `summarizeAttempt` and reviews every question with the chosen and the correct option, the per-answer points, the quote, the source link and the picture credit; a page without a stored run of that quiz shows «Результат не найден» and offers the playthrough; the stored entry is checked by a small guard in `lib/player-run.ts`, not by zod; the picture credit moved to `components/player/media-credit.tsx` for the player and the review | the screen has to print the score by the mechanic rule and review the answers the player actually gave, while the `attempts` tables belong to the next subtask, so the browser keeps the run for the session; zod put 25 kB into the player bundle (140 kB against 117 kB First Load JS) | `lib/result.test.ts` 6 tests and `lib/player-run.test.ts` 6 tests, `lib/format.test.ts` 3 added, `lib/player-quiz.test.ts` carries the strategy (376 tests green), `pnpm build` passes (`/play/[quizId]` 3.56 kB, `/play/[quizId]/result` 2.94 kB, 117 kB First Load JS); live check on 2026-12-23 in a copy with `DATA_MODE=fixtures LLM_PROVIDER=rules`: «Разминка» answered right, wrong, right, right, wrong showed «60%», «3 из 5 баллов · верных ответов: 3 из 5», «Правило начисления: 1 балл за каждый верный ответ.», five cards with «Верно»/«Неверно», «+1 балл»/«0 баллов», the quote and the source link; a reload kept the result; «Сыграть ещё раз» returned to «Вопрос 1 из 5»; «Хардкор» with four right answers and one mistake showed «86%», «6 из 7 баллов», the mixed rule and «+1,5 балла» on the correct cards, and the picture question showed its file with the credit; `/play/1/result` with the run of quiz 5 showed «Результат не найден»; `/play/999/result` and `/play/abc/result` answered `404`; `scrollWidth = innerWidth = 360` at 360 px and 1280 px |
| A finished playthrough becomes an attempt when the player presses «Завершить»: the browser sends the quiz, the chosen question and option, the time spent and the start and finish times to `finishAttemptAction`, and the server recomputes the correctness, the target difficulty of every answer, the score, the accuracy and `final_difficulty` from the stored quiz and the global `adaptation_state`, then writes one `attempts` row and its `attempt_answers` rows in the order the answers were given; a question or option outside the quiz, an empty run and a finish before the start are refused. The result screen still reads the browser run, so a failed record shows a toast with «Повторить» and the result opens anyway | the browser cannot be trusted with correctness or difficulty, and the target comes from the same player loop the screen runs; only a finished run is stored, so an abandoned attempt needs no row; the result screen already has the run at hand, and the player accuracy signal reads `attempts` in M4 | `lib/db/attempts.test.ts` 3 tests, `lib/attempt.test.ts` 5 tests (384 total), `pnpm build` passes (`/play/[quizId]` 3.62 kB, 118 kB First Load JS); live check on 2026-12-23 in a copy with `DATA_MODE=fixtures LLM_PROVIDER=rules` and the five-question «Разминка» of «Зимнее солнцестояние»: answers wrong, right, right, right, wrong showed «60%» and «3 из 5 баллов · верных ответов: 3 из 5», and the database held one attempt with `score = 3, total = 5, accuracy = 0.6, final_difficulty = 1` and five answers with `is_correct` 0, 1, 1, 1, 0 and `difficulty_at` 2, 1, 1, 2, 2; an edit of question 1 appeared in the next playthrough («[правка]») and its attempt held `score = 2, accuracy = 0.4` with `difficulty_at` 2, 2, 1, 1, 1; `scrollWidth = innerWidth = 360` at 360 px |
| Adaptation parameters are described once in `lib/adapt/state.ts` with their scope, key, default and bounds: the four global player-loop parameters (`ability_start` 2, bounds 1..3; `step_up` 1; `step_down` −1; `difficulty_bias` 0, bounds −1..+1); reading clamps a stored value to its bounds, `writeAdaptationValue` clamps then upserts one row and returns the effective before and after for the event log, and a row that is not a known parameter is ignored on read | one description keeps defaults and bounds from drifting between the player loop and the `/adaptation` screen; clamping on read and write means a hand-edited database cannot move a value outside its bounds | `lib/adapt/state.test.ts` 11 tests: defaults of an empty table, stored values, a row of another scope ignored, clamping on read and write, an upsert that keeps one row and moves `updated_at`, an unknown parameter and a non-finite value; 396 tests green on 2026-12-23; `pnpm exec tsc --noEmit` exit 0; `pnpm build` passes in an isolated copy (First Load JS 102 kB shared) |

| Adaptation keeps one loop, driven by the player: a finished attempt recalculates `difficulty_bias` from the average accuracy of all stored attempts — below 40% → −1, above 80% → +1, in between 0 with the bounds themselves in between; `signalAttemptAccuracy` writes the value and, only when it moved, appends one `adaptation_events` row (`reason: attempt_accuracy`, `trigger: player`, payload with the attempt id, the average and the attempt count); `finishAttemptAction` calls it after `recordAttempt`, and both writes share one transaction | the brief asks for adaptation by the actions of the editor or the player and names the player's answers → the difficulty of the next questions as its example, so one loop covers the requirement; the log keeps only the attempts that moved the bias, so it stays readable; the signal sits in the action layer, as `recordAttempt` stays a recorder | `lib/adapt/signals.test.ts` 6 tests: no attempts, the average below 40%, above 80%, a return to 0 between the bounds, the 40% and 80% bounds themselves, an unchanged bias; 396 tests green on 2026-12-23; `pnpm exec tsc --noEmit` exit 0; `pnpm build` passes in an isolated copy |
| The `/adaptation` screen reads one view: the stored parameters and the newest 50 rows of `adaptation_events` (`ADAPTATION_EVENTS.limit`), newest first with the later id on top when two rows share a moment. The effect block prints the target of a new attempt — `ability_start` plus `difficulty_bias`, kept on the 1..3 scale — in words against the ability start: lowered, raised or equal (`targetEffect`). A log row prints its parameter, before → after, the time in UTC, the reason, the trigger and the attempt details of its payload (attempt id, average accuracy, attempt count). `formatSigned` and `formatTimestamp` join the shared formatters, and links to the screen sit in the feed footer and on the result screen | the plan requires `/adaptation` to show the parameters, their effect in words and the before → after log, and a reviewer has to reach the screen from the screens they already use; the stored timestamp is UTC, so the screen names it instead of passing it off as local time; an unknown scope, trigger, reason or a value that is not a number stops the read instead of printing a wrong row | `lib/db/adaptation-events.test.ts` 6 tests (order, tie, limit, a broken value and an unknown trigger refused), `lib/adapt/summary.test.ts` 6, `lib/adaptation.test.ts` 2, `lib/format.test.ts` 4 added (414 tests green in 44 files), `pnpm exec tsc --noEmit` exit 0, `pnpm build` passes (`/adaptation` 530 B, 106 kB First Load JS); live check on 2026-12-23 in a copy with `DATA_MODE=fixtures LLM_PROVIDER=rules`: a fresh database showed the defaults, «Целевая сложность совпадает со стартом: 2» and the empty log; a playthrough of «Что это за тема?» with 0% accuracy moved `difficulty_bias` to −1, the screen showed «Целевая сложность снижена до 1» and one row «Смещение сложности 0 → −1», «23 декабря 2026, 17:19 UTC · средняя точность попыток · игрок», «попытка №1 · средняя точность 0% · всего попыток: 1»; «Адаптация →» showed in the feed footer and on the result screen; `scrollWidth = innerWidth = 360` on `/adaptation` and the result page |
| Adaptation reset deletes the stored rows of the four known `global` parameters, so a reset state equals a fresh database, and logs one `adaptation_events` row per parameter that actually moved (`before → after`, `reason: manual_reset`, `trigger: reset`, empty payload); a parameter already at its initial value logs nothing, a stored initial value is removed without a log row, and rows of another scope stay; the button sits in its own panel on `/adaptation` and the toast names whether anything moved | the initial values keep one source in `lib/consts.ts`, so a later change of a default reaches a reset database; `readAdaptationParams` already treats a missing row as the default, and the schema and the screen already name the `reset` trigger | `lib/adapt/reset.test.ts` 6 tests (fresh database, deleting moved values with their events, an initial value logged nothing, a stored default removed without a row, earlier log rows kept, another scope left alone), `lib/db/adaptation-events.test.ts` 1 added (421 tests green in 45 files on 2026-12-23); `pnpm exec tsc --noEmit` exit 0; `pnpm build` passes (`/adaptation` 1.08 kB, 110 kB First Load JS); live check on 2026-12-23 in a copy with `DATA_MODE=fixtures LLM_PROVIDER=rules`: «Разминка» of «Зимнее солнцестояние» with 1 of 5 correct moved the bias to −1 («Целевая сложность снижена до 1», the row «0 → −1 · средняя точность попыток · игрок»); «Сбросить адаптацию» showed the toast «Адаптация сброшена», «Целевая сложность совпадает со стартом: 2» and the row «−1 → 0 · ручной сброс · сброс», the database held no `adaptation_state` rows, 2 events and the attempt; a reload kept it; a second press showed «Параметры уже на начальных значениях» and added no row; `scrollWidth = innerWidth = 360` at 360 px |

| Contrast and the 360 px layout are verified on every screen: text and hover states meet WCAG AA. An unanswered option of the player keeps `text-muted` on the card, and an accent action darkens to `--color-accent-strong` (`#973a22`) on hover | `text-muted opacity-70` measured 2.92:1 on a card, and `hover:opacity-90` pulled white on accent down to 4.32:1 — both under 4.5:1 for small text; a separate hover colour stays inside the terracotta palette | browser audit on 2026-12-23 in a copy with `DATA_MODE=fixtures LLM_PROVIDER=rules` and a fresh database: `/`, `/topics/[id]` with a ready set and with a set stopped at the facts stage, `/editor/[quizId]`, `/play/[quizId]` before and after a right and a wrong answer, `/play/[quizId]/result` empty and with a stored run, `/adaptation` and a missing page, at 360 and 1280 px — `scrollWidth = innerWidth`, no element crossed the viewport, every visible text node met its threshold after the two fixes; the audit re-read every text node with its effective background, so a token change cannot pass silently; computed hover on «Сгенерировать 5 викторин» and «Играть →»: `rgb(151, 58, 34)` at opacity 1, 7.13:1; the toast at 360 px spans 16–344 px with 17.68:1 and 5.37:1; 421 tests in 45 files green, `tsc --noEmit` exit 0, `pnpm build` exit 0 in an isolated copy |

| Every screen carries a loading skeleton inside a `Suspense` boundary of its page, an `ErrorPanel` for a failed load and an empty state for its lists: the sources panel prints a line for an empty list (a refresh always stores the article source, so only a hand-edited database reaches it), and no screen has a skeleton of its own: `Skeleton` in `components/ui/` is a wrapper with `loading` around an ordinary element (`placeholder` is the sample copy that holds the room the value takes and is put into the wrapped element, so the copy keeps the element's own type; `shape` gives the sweep the element's radius; `className` only adds layout to the wrapper while it holds the place). While `loading` the element or its placeholder stays in the layout unseen under the sweep; with `loading={false}` `Skeleton` returns its child unchanged. Each screen is one component for both states — `FeedList`, `SourcesPanel`, `MediaPanel`, `QuizRow`, `EditorScreen`, `EditorControls`, `QuestionCard`, `PlayerScreen`, `QuizPlayer`, `ResultScreen`, `QuizResultView`, `EffectPanel`, `ParametersPanel`, `EventLog`, `ResetControl` — taking `loading` and passing `placeholder` where a value is data; the six `*-skeleton.tsx` files and `PendingSet` left. The sweep is the built-in `bg-skeleton bg-linear-to-r from-transparent from-30% via-white/70 via-50% to-transparent to-70% bg-size-[200%_100%] animate-shimmer motion-reduce:animate-none motion-reduce:bg-none` over `--color-skeleton #dedbd6` and `--animate-shimmer` with `@keyframes shimmer` inside `@theme`. The id is checked with `getQuiz` before the boundary, so an unknown id answers `404`, and the load itself stays inside `ErrorPanel` | the brief requires loading skeletons, error screens and empty states on every screen; a `loading.tsx` streams before `notFound()` is reached and turns an unknown id from `404` into `200` (`docs/ai-history/03-sources.md` §23–24), so the boundary sits inside the page after the row check, as the topic page already does; the SQLite read is synchronous, so the fallback shows on a client navigation while the payload is on its way; the wrapper keeps the element's own markup and classes, so the box takes the element's real size instead of sizes picked by hand, the way `cld-web-apps` uses its `SkeletonContainer` (the owner's reference): the component renders with `loading`, static labels stay visible and the data waits under the sweep, while each value carries its `placeholder` copy in the markup — `Skeleton` puts the copy into the wrapped element, so it keeps the element's own type; the first skeletons were pale blocks — `bg-inset #f1ede6` measured 1.17:1 on a card and 1.04:1 on the canvas, and `animate-pulse` halved that again, so a card read as an empty plate | `pnpm test` 421 tests in 45 files green; `pnpm exec tsc --noEmit` exit 0; `pnpm build` exit 0 in an isolated copy (`/adaptation` 1.13 kB, `/editor/[quizId]` 4.06 kB, `/play/[quizId]` 4.15 kB, `/play/[quizId]/result` 5.82 kB, `/topics/[id]` 3.66 kB, 102 kB shared First Load JS); the built CSS carries `.animate-shimmer`, `@keyframes shimmer` and the `@media (prefers-reduced-motion: reduce)` rules of `motion-reduce:animate-none` and `motion-reduce:bg-none`; contrast on 2026-12-24: `#dedbd6` is 1.38:1 on a card and 1.23:1 on the canvas against 1.17:1 and 1.04:1 before (`#d3cabc` measured 1.62:1 and 1.44:1 and read as a dirty tone, so the placeholder tone is nearly neutral); the streamed HTML of `/adaptation`, `/editor/1`, `/play/1/result`, `/` and `/topics/11` carries the fallbacks with 21, 30, 27, 41 and 20 `Skeleton` wrappers, each a sweep overlay over an `invisible` copy (`visibility: hidden`) and none of them empty; every data value in them carries its `placeholder` in the markup, checked on 2026-12-24 against that HTML: «Рейтинг Википедии за 22 декабря 2026.», «35 631», «×69,8», «16–22 дек», «Иллюстрация: автор · лицензия · Викисклад», «Солнцестояние в Стоунхендже», «Автор файла», «CC BY-SA 4.0 · страница файла», «← Зимнее солнцестояние», «Что это за тема?», «Лёгкая · 5 вопросов · правила · черновик», «Статус: черновик. Отметить викторину готовой можно только после всех проверок.», «Отметить готовой к публикации», «сгенерирован», «верно или миф · лёгкая», «Источник: Зимнее солнцестояние», «Целевая сложность совпадает со стартом: 2», «+1», «−1», «Смещение сложности», «23 декабря 2026, 17:19 UTC · средняя точность попыток · игрок», «Разминка», «Лёгкая · 5 вопросов», «60%», «3 из 5 баллов · верных ответов: 3 из 5», «Правило начисления: 1 балл за каждый верный ответ.», «Лёгкая · +1 балл», «Ваш ответ: Зимнее солнцестояние»; the loaded DOM of `/`, `/editor/1`, `/adaptation`, `/topics/11` and `/play/1/result` holds no `.animate-shimmer` or `.invisible` element; the overlay at 1280 px has `animationName: shimmer`, `animationDuration: 1.6s`, `backgroundColor: rgb(222, 219, 214)` and the gradient over `backgroundSize: 200% 100%`, while under `prefers-reduced-motion: reduce` it is `animationName: none` with `backgroundImage: none`; screenshots at 1280 px of the loading states on `/`, `/editor/1`, `/adaptation`, `/play/1/result` and `/topics/11` show the static labels visible with the data under the sweep; `/play/2` played to «40%» with its review and «Сохранить вопрос» without changes toasted «Изменений нет»; `/editor/999`, `/play/999`, `/play/999/result` and `/topics/999` answered `404`; `scrollWidth = innerWidth = 360` on the adaptation skeleton at 360 px; live check on 2026-12-24 in a copy with `DATA_MODE=fixtures LLM_PROVIDER=rules` and a fresh database: `/topics/11` built a ready set of five quizzes; `/topics/999`, `/editor/999`, `/editor/abc`, `/play/999`, `/play/999/result`, `/play/abc/result` answered `404`; `/`, `/topics/11`, `/editor/1`, `/play/1`, `/play/1/result` and `/adaptation` answered `200`; the RSC payload of `/adaptation` and `/play/2/result` carries its fallback; a click on «Адаптация →» showed the skeleton at 22 ms and the screen at 323 ms, «Редактировать» at 30 ms and 339 ms, «Играть →» at 29 ms and 331 ms; a finished «Разминка» (2 of 5) reached `/play/2/result` with «40%» and «Разбор ответов»; `/play/1/result` without a stored run showed «Результат не найден» and `/adaptation` its empty log «Пока ни одна попытка не сдвинула параметры»; `scrollWidth = innerWidth = 360` on `/adaptation` and `/editor/1` at 360 px |
| Shared class sets: `PageShell` and `Eyebrow` in `components/ui/` carry the repeated markup, `Panel` keeps only the card surface, and the action sets are `@utility` rules in `app/globals.css` (`action-primary`, `action-secondary`, `link-inline`, `link-muted`); `className` carries a page's width, gap and padding classes and the layout classes of a block; the quiz row links that differ (`EDIT_LINK`, `PLAY_LINK`) stay local | every screen repeated the same `<main>`, eyebrow, primary and secondary button and two text links, so a change to a button or a page rhythm had to reach every file; a component fits markup that repeats, while a utility fits the same look on a `<button>` and a `<Link>` that keep their own layout classes; the card keeps only its surface, because padding and flex classes differ per block | built CSS carries `.action-primary` with `:hover{background-color:var(--color-accent-strong)}` and `:disabled{opacity:.6}`, `.action-secondary` with `:hover{border-color:var(--color-accent)}`, `.link-inline` and `.link-muted`; computed on a running copy with `DATA_MODE=fixtures LLM_PROVIDER=rules` on 2026-12-24: hover on «Сбросить адаптацию» `rgb(151, 58, 34)` at `8px 16px`, radius 6 px, 14 px, weight 600; `/` main `max-width 1152px`, `row-gap 48px`, eyebrow 12 px uppercase, letter-spacing 1.2 px, `rgb(168, 67, 42)`; `/nope` answers `404` with `justify-content: center`, `row-gap 24px`, `max-width 768px`; `scrollWidth = innerWidth = 360` at 360 px; `pnpm test` 421 tests in 45 files, `pnpm exec tsc --noEmit` exit 0, `pnpm build` exit 0 |


## 3. Stack and versions

- Node ≥ 22.5 (host runs 22.23.5; `node:sqlite` appeared in 22.5), pnpm 9.1
- `next 15.5.29`, `react 19`, `typescript 5`, `tailwindcss 4.3.5`, `zod 4.6.7`, `vitest 5.1.2`
- SQLite is provided by Node itself through `node:sqlite` (`DatabaseSync`), so the project has no native dependency to compile
- External services: `ru.wikipedia.org`, `commons.wikimedia.org`, `wikimedia.org/api/rest_v1` (statistics), `text.pollinations.ai` (AI)
- Environment variables: `LLM_PROVIDER=pollinations|rules` (default `pollinations`), `WIKI_PROJECT=ru.wikipedia`, `DATA_MODE=live|fixtures`

### 3.1 Tailwind CSS 4 setup

- Packages: `tailwindcss@4.3.5` + `@tailwindcss/postcss`. In v4 the PostCSS plugin lives in a separate package, and `autoprefixer` / `postcss-import` are not needed — prefixing and imports are built in.
- `postcss.config.mjs`: `export default { plugins: { "@tailwindcss/postcss": {} } }`.
- `app/globals.css`: `@import "tailwindcss";` followed by a `@theme` block with our tokens.
- No `tailwind.config.js`: content is detected automatically, theming happens in CSS.
- Design tokens: colours `--color-canvas` (page), `--color-surface` (cards), `--color-inset` (tracks), `--color-skeleton` (`#dedbd6`, the placeholder tone of loading skeletons), `--color-ink`, `--color-muted`, `--color-line`, `--color-accent`, `--color-accent-strong` (the hover fill of an accent action), `--color-accent-soft`; semantic fonts `--font-primary` (Mulish — text and UI, weight 200–1000) and `--font-secondary` (Playfair Display — headings only); `--radius-card` (12 px) for cards, `--radius-ticket` (6 px) for controls; `--shadow-card` separates a card from the canvas, because a white card on this page differs by 1.13:1 and no border is needed; `--ease-snappy` for micro-interactions; `--animate-shimmer` with its `@keyframes shimmer` inside `@theme` gives the `animate-shimmer` utility, and `Skeleton` in `components/ui/` draws the sweep with the built-in `bg-linear-to-r` band, `bg-size-[200%_100%]` and `motion-reduce:animate-none motion-reduce:bg-none` over the element or its `placeholder` it wraps while `loading`.
- Both families are self-hosted. Mulish ships as four woff2 subsets (`mulish-cyrillic`, `mulish-cyrillic-ext`, `mulish-latin`, `mulish-latin-ext`) declared with their `unicode-range`, 94 KB in total, so the browser downloads only the ranges it renders; Playfair Display ships as one static woff2 at weight 500 (`playfair-display-medium.woff2`, 85 KB, Latin and Cyrillic in one file, so no `unicode-range`) and is used for headings only. `OFL-Mulish.txt` and `OFL-Playfair-Display.txt` sit next to the files, as the licence requires. No request leaves the app for Google Fonts, so the offline demo works.
- Styling: utilities directly in markup, no arbitrary values where a built-in utility exists; repeated blocks live in `components/ui/` (`PageShell` — the page shell, `Eyebrow` — the section label, `Panel` — the card surface, `StatList` — equal-width labelled values, `Skeleton` — the loading wrapper, `ErrorPanel` with `RetryButton`), a page's width, gap and padding classes and a block's layout classes are passed through `className`, and the action sets that repeat on buttons and links are single `@utility` rules in `globals.css` (`action-primary`, `action-secondary`, `link-inline`, `link-muted`), built with `@apply` inside the rule.
- Base typography and palette live in one place: `@layer base` in `globals.css` sets the canvas background, ink text, `--font-primary` and the focus outline, so screens never repeat `bg-canvas` / `text-ink` on the body.
- Layout rule: the spacing scale is 4/8, and inside a block is always tighter than between blocks — the card keeps 20 px between its blocks and 16 px sits between cards.
- Check (2026-12-11): `bg-canvas` → `rgb(244, 241, 236)`, `bg-surface` → `rgb(255, 255, 255)`, `rounded-card` → 12 px, `shadow-card` present; both faces report `loaded` and render Cyrillic — Mulish in text, Playfair Display in headings; `pnpm build` passes without warnings; the feed renders at 1280 and 360 px with `scrollWidth = innerWidth = 360`; `globals.css` does not duplicate tokens elsewhere.

---

## 4. Project structure

```
quiz-factory/
├─ app/
│  ├─ layout.tsx · page.tsx              # feed of popular topics
│  ├─ error.tsx · global-error.tsx       # a failure never leaves a blank screen
│  ├─ not-found.tsx
│  ├─ globals.css
│  ├─ topics/[id]/page.tsx               # topic: sources, media, facts, 5 quizzes
│  ├─ editor/[quizId]/page.tsx           # question editor and readiness
│  ├─ play/[quizId]/page.tsx             # playthrough with adaptive difficulty
│  ├─ play/[quizId]/result/page.tsx      # result and answer review
│  ├─ adaptation/page.tsx                # parameters, before → after log, reset
│  ├─ adaptation/actions.ts              # reset adaptation parameters
│  ├─ topics/actions.ts                  # generate the five quizzes of a topic
│  ├─ editor/actions.ts                  # save a question, mark the quiz ready
│  └─ play/actions.ts                    # record a finished attempt
├─ components/feed/           # topic card, sparkline and the feed list with its loading state
├─ components/topic/          # the three numbers, sources, media gallery
├─ components/editor/         # editor screen, question card and readiness checks
├─ components/player/         # player and result screens, question, difficulty meter, feedback, media credit and review
├─ components/adaptation/     # parameters, effect, event log and the reset control
├─ components/ui/             # PageShell (page shell), Eyebrow (section label), Panel (card surface), StatList (labelled values), Skeleton (wraps an element with loading and its placeholder under the sweep), ErrorPanel and RetryButton shared by screens
├─ components/toast/         # provider, viewport and store: a failure becomes a toast
├─ lib/
│  ├─ consts.ts                          # paths, User-Agent, endpoints, request, trend, media and toast rules
│  ├─ types.ts                           # domain types shared by the layers
│  ├─ errors.ts                          # AppError, ActionResult, toAppError, runAction
│  ├─ helpers.ts                         # errorMessage: the text of any thrown value
│  ├─ db/{migrations/,migrate.ts,client.ts,sql.ts,settings.ts,topics.ts,materials.ts,
│  │       facts.ts,quiz-sets.ts,quizzes.ts,questions.ts,attempts.ts,adaptation-events.ts,
│  │       runs.ts,repo.ts}   # repo.ts re-exports the modules above
│  ├─ sources/{wikimedia.ts,cache.ts,throttle.ts,media.ts,fitness.ts,fixtures.ts,source-keys.mjs}
│  ├─ feed.ts                            # ranking → rules → snapshot
│  ├─ topic.ts                           # topic page: sources and gallery, kept in the database
│  ├─ editor.ts                          # readiness checks and editor types shared by screen and action
│  ├─ editor-quiz.ts                     # editor page: quiz, topic, sources and gallery in one read
│  ├─ player.ts                          # player types shared by the screen, without Node imports
│  ├─ player-quiz.ts                     # player page: quiz, questions, source links and file credits
│  ├─ player-run.ts                      # the finished run the browser keeps for the result screen
│  ├─ result.ts                          # score by the quiz strategy and the review of every answer
│  ├─ attempt.ts                         # records a finished run as an attempt with its score and answers
│  ├─ format.ts                          # numbers, dates and source links as text
│  ├─ sparkline.ts                       # geometry of the 7-day line
│  ├─ generate/{facts.ts,templates.ts,distractors.ts,gate.ts,pipeline.ts,
│  │            quizzes.ts,run.ts,error.ts,
│  │            providers/{types.ts,shared.ts,rules.ts,
│  │                       pollinations.ts,pollinations-prompt.ts,pollinations-answer.ts}}
│  ├─ adapt/{state.ts,signals.ts,select.ts,reset.ts}
│  └─ scoring.ts
├─ scripts/{reset.mjs,seed-fixtures.mjs}
├─ public/fonts/          # self-hosted Mulish subsets, Playfair Display, both OFL notices
├─ data/                 # db + cache + fixtures (db and cache are git-ignored)
├─ docs/{plan.md,ai-history/,screenshots/}
└─ README.md
```

Modules ship a `*.test.ts` next to them: `pnpm test` runs vitest with no extra config.

## 5. Data model (`data/quiz-factory.db`)

- `topics` — id, title, wiki_title, project, views_day, views_7d, trend_pct, rank, summary, lead_image_url, lead_media_json, fetched_at, has_baseline, daily_json
- `topic_sources` — id, topic_id, kind (`article|commons`), title, url, snippet, author, license, fetched_at
- `topic_media` — id, topic_id, source_id, file_page_url, thumb_url, license, author, caption, position
- `facts` — id, topic_id, source_id, text, snippet, section (`lead|body`), fact_type (`date|number|entity|statement`), difficulty_hint
- `quiz_sets` — id, topic_id, provider, status, created_at
- `generation_runs` — id, topic_id, quiz_id, stage (`sources|facts|questions|media`), status (`ok|failed`), provider, error, usage_json, started_at, finished_at
- `quizzes` — id, set_id, title, strategy, mechanic_mix, difficulty, generation_state, readiness (`draft|ready`), provider
- `questions` — id, quiz_id, mechanic, prompt, explanation, source_id, media_id, difficulty, origin (`generated|editor`), state (`generated|edited`), position
- `answer_options` — id, question_id, text, media_id, is_correct, position
- `attempts` — id, quiz_id, started_at, finished_at, score, total, accuracy, final_difficulty
- `attempt_answers` — id, attempt_id, question_id, option_id, is_correct, difficulty_at, ms_spent
- `adaptation_state` — key, scope (`global`), value_json, updated_at; primary key `(scope, key)`
- `adaptation_events` — id, created_at, scope, key, before, after, reason, trigger (`player|reset`), payload_json
- `settings` — key, value (`llm_provider`, `data_mode`)

## 6. Core logic

### 6.1 Sources and popularity

1. `pageviews/top/{project}/all-access/{date}` → daily ranking (views, rank). The newest day is probed first; a day that is not published yet is not probed again for 15 minutes.
2. "Fits as a topic" filter (`lib/sources/fitness.ts`): the namespace is the `ns` field of the `extracts` response — `0` is an article, and the API resolves aliases (`ВП:` → `Википедия:`); a free name rule then rejects a `Список_…` / `List of …` aggregator, a landing page (`Main_Page`, `Заглавная_страница`) and a bare calendar page (`8_декабря`, `December_8`); finally at least one usable file and a lead of at least 200 characters are required. The namespace, name and lead rules live in `checkLead` and are measured after `trim`; the feed calls it before it spends a media or trend request, so the two paths cannot drift. `partitionTopics` returns the fitted topics and the rejected ones with the reason (`service_page | short_lead | no_media`) for the feed. Whether the article has enough text for questions is decided on the full text in §6.2.
3. `pageviews/per-article/.../daily` for the last 10 days → `views_7d`, `trend_pct = mean_last_3_days / mean_previous_week − 1`, `has_baseline`; a day without data counts as zero views.
4. Popularity is not computed: the feed keeps the ranking order of `pageviews/top`, and both the card and the topic page show the same three numbers the wiki publishes — views for 7 days from `per-article`, the week-over-week change from that series, and the place in the daily ranking. A card and the topic page never explain different metrics, because there is only one set.
5. Media: `prop=images` for the article, the lead file from `pageimages` always added, `prop=imageinfo` on Commons in chunks of 5. A file is usable with a raster mime, width ≥ 320 and a licence; the order is lead → file name mentions the topic → caption mentions it → the rest, and that place is stored with the file in `topic_media.position`, so the gallery keeps the order of the last read and a new lead file takes the first place; `utm_*` is stripped from URLs.
6. Responses are cached in `data/cache/` with a 20 s timeout and 2 retries. A `429` waits out the server's `Retry-After`, bounded by the caller's patience (`patienceMs`, 5 s by default): a render cannot sleep for an hour, a background step can ask for more. With `DATA_MODE=fixtures` the source layer answers from `data/fixtures/{project}.json` without the network or `data/cache`, and the snapshot's capture day fixes the ranking and trend window; a missing fixture or an unsupported `DATA_MODE` is a non-retryable `config` error. In `live` mode a failed load shows an error panel; Retry appears only when `retryable` is true, and `app/error.tsx` covers unexpected render failures.
7. Every request passes one gate (`lib/sources/throttle.ts`): requests go one at a time, and a `429` closes only that host until the moment the server named — no interval is invented, and `ru.wikipedia.org`, `commons.wikimedia.org` and `wikimedia.org` keep separate windows. The feed reads one candidate at a time on top of that. `ru.wikipedia` and Commons both answer `429` to a parallel burst (measured `Retry-After: 39` on 2026-12-11), and the User-Agent names the public repository, as the API etiquette requires. A cold run with no spacing sent 62 requests in 13.8 s without a single refusal on 2026-12-11. The snapshot lives in `topics`, so only the first build pays for the network.
8. A ranking day that yields no topic clears the snapshot of its project: `saveFeed` deletes the rows instead of keeping yesterday's, so the feed shows the empty state rather than old cards under a new date. Freshness comes from `feed_refreshed_at:<project>` in `settings`, not from the stored cards, so an empty day is rebuilt once and then served from the database for six hours; the key is per project, so switching `WIKI_PROJECT` cannot borrow another feed's age. `lib/db/repo.test.ts` covers the empty snapshot, a topic that left the ranking, another project's rows and a repeated save; `lib/feed.test.ts` covers the empty day and the six-hour rebuild.

### 6.2 Generation

Run stages are written to `generation_runs` (`sources → facts → questions → media`), so a failure shows exactly what did not finish.

- **Facts** (`facts`): an article whose full text is shorter than 800 characters is rejected before extraction; sentences of 60–220 characters from the extract; the type is inferred from content (date, number, quoted or capitalised entity, statement); the exact snippet is stored.
- **Provider order:** `pollinations` (primary) → `rules` (fallback, instant, no waiting).
- **`pollinations`**: `POST https://text.pollinations.ai/openai`, `model: openai-fast`, JSON strictly validated by a zod schema, **one request = one quiz**. Measured: 3.2 KB request / 3.1 KB response, 1,034 tokens, 0.32 s. The whole set in one request is impossible — verified: the response truncates at 1,500 completion tokens on the anonymous tier.
- **`rules`**: cloze questions (drop a date, number or entity), true-or-myth from a fact, guess-by-image (article photo → four name options). Distractors come from the same material, of the same type and magnitude. No model: plain code, works offline in milliseconds.
- **Instant fallback:** on `402 FREE_LIMIT`, a timeout or invalid JSON the quiz is generated by the rules provider immediately and marked "written by rules". No 45-second waits inside generation: the set of five quizzes is ready in 1–5 s. Next to it a "Generate with AI · available in N s" button with a countdown taken from `Retry-After`.
- **Accuracy gate (`lib/generate/gate.ts`, shared by both providers):** the source quote must prove the question: a cloze answer and every number of the prompt stand in the quote; a true statement is the quote itself; a myth differs from the quote and takes its numbers from the facts of the material; a guess-by-image question names the topic and shows a file of the gallery. A question that fails is dropped with a reason (`ACCURACY_REJECTION_REASONS`); when no accurate question remains from the AI reply, `rules` answers at once (`inaccurate`). AI only rewrites a fact, it never invents one.

### 6.3 The five quizzes and scoring

| # | Title | Mechanic | Difficulty | Scoring rule |
|---|---|---|---|---|
| 1 | "What topic is this?" | guess by image | easy | 1 point per correct option |
| 2 | "Warm-up" | multiple choice (facts from the lead) | easy | 1 point |
| 3 | "Numbers and dates" | multiple choice (cloze) | medium | 1 point |
| 4 | "True or myth" | true / false | medium | 1 point |
| 5 | "Hardcore" | mixed + adaptive delivery | hard | 1 point, plus 0.5 for a correct answer above the current difficulty |

Attempt total: `score / max × 100`. The result screen prints the rule of the applied mechanic and reviews every question with a link to its source.

### 6.4 Adaptation

The adaptation loop is driven by the player: answers move the difficulty of the next question, and the accuracy of finished attempts moves the bias.

| Parameter | Initial | Change rule | Bounds |
|---|---|---|---|
| `ability_start` | 2 | start of every attempt | 1..3 |
| `step_up` | +1 | two correct answers in a row → next question is harder | — |
| `step_down` | −1 | one mistake → next question is easier | — |
| `difficulty_bias` | 0 | average accuracy of all stored attempts < 40% → −1; > 80% → +1; in between → 0 (recalculated after every attempt; the bounds themselves count as in between) | −1..+1 |

- The effect is shown in words: "target difficulty lowered to 1" — the ability start plus the bias.
- Every change that moves a value is written to `adaptation_events`: values before → after, reason (`attempt_accuracy`), trigger (`player|reset`), reference to the attempt; a value that stays where it was writes nothing.
- **Reset:** the "Reset adaptation" button restores the initial values and records a `reset` event; full `pnpm reset` removes the database and cache.

### 6.5 Errors, retries, empty states

- Every network call: 15–60 s timeout, up to 2 retries with backoff, disk cache.
- Every error carries `kind` (`timeout | network | http | schema | cache | missing | config`), `retryable` and, for source failures, `stage`; the screen names the failed stage and shows Retry only when a retry may help.
- Nothing fails silently: an action shows a toast with the reason and a «Повторить» button when a retry may help; a page failure shows an error panel. A `catch` either rethrows or returns `ActionResult` and logs the original error.
- The error screen names the unfinished stage (`sources / facts / questions / media`) and offers Retry.
- Empty state: "this topic has too few facts — pick another one", with a link back to the feed.

### 6.6 State storage and reset

- `data/quiz-factory.db` — SQLite with all entities, edits and adaptation parameters.
- `data/cache/` — external API responses; `data/fixtures/` — a snapshot for the offline demo.
- `pnpm reset` removes the database and cache; a separate button resets only adaptation. Both scenarios are described in the README.

## 7. Screens and visual style

| Screen | What it shows |
|---|---|
| `/` topic feed | cards in the order of the daily ranking, each with its three numbers — views, trend, rank — a 7-day sparkline, and a "Generate 5 quizzes" button |
| `/topics/[id]` topic | popularity explained by the same three numbers the card shows, sources with links, media with license and author, facts, the list of quiz sets with statuses |
| `/editor/[quizId]` editor | questions with the source quote, editing of text and options, "ready to publish" mark, validation (at least 3 questions, every one sourced, exactly one correct answer) |
| `/play/[quizId]` playthrough | one question at a time, difficulty indicator, immediate feedback with a link to the source |
| `/play/[quizId]/result` | score by the mechanic rule, answer review, "play again" |
| `/adaptation` | current parameters, before → after event log, effect summary, reset |

**Style:** modern editorial — a warm neutral canvas, white cards separated by a soft shadow instead of a border, one sans (Mulish) for text and one serif (Playfair Display) for headings, restrained terracotta accent. No default gradients, no stock UI kits. Required on every screen: loading skeletons, error states, empty states, responsive layout from 360 px up to a wide screen.

- Topics, sources, media, questions and results differ by card type and status colour — they cannot be confused.
- Every action produces a visible reaction: click → indicator → result or error with a Retry button. A reviewer never has to guess what happened.
- Failures appear as toasts (bottom right, full width on narrow screens) or as an error panel; the text is plain, without codes and stacks.

---

## 8. Stages

Statuses are updated here. A stage is not closed until its acceptance criteria are checked.

### M0 — Foundation `☑`
- [x] dependencies (§3), `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`
- [x] Tailwind 4 per §3.1: `postcss.config.mjs`, `@import "tailwindcss"`, tokens in `@theme`, custom colour check
- [x] `lib/db/schema.sql` (all tables from §5), `client.ts` (database created on first run), `repo.ts`
- [x] `scripts/reset.mjs` + `pnpm reset`
- [x] `app/icon.svg` — the favicon Next serves, so `/favicon.ico` does not answer `404`
- [x] `.gitignore`, `.env.example`, `git init`, first commit
- [x] `README.md` — skeleton (run, data, limitations)
- [x] `docs/ai-history/01-planning.md`

**Acceptance:** `pnpm install && pnpm dev` opens the placeholder feed; the database is created automatically; `pnpm reset` removes it.

### M1 — Sources and popularity `☑`
- [x] `lib/sources/wikimedia.ts`: ranking, trend, extract, media, licenses; timeouts, retries, cache
- [x] popularity: the feed keeps the wiki's daily ranking order, the screens show views, trend and rank
- [x] "fits as a topic" filter
- [x] topic feed: cards, sparkline, the three numbers
- [x] feed design pass: tokens, one type scale, two-column grid, card layout
- [x] topic page: the three numbers, sources, media with attribution (facts wait for the extraction in M2)
- [x] offline fixtures and an error screen with a Retry button

**Acceptance:** the feed shows at least 10 real topics with views and trend; every image shows license, author and link; with the network disabled the fixture path works.

### M2 — Generation and editor `☑`
- [x] `facts.ts`: fact extraction and typing with snippets
- [x] `providers/rules.ts`: cloze, true-or-myth, guess-by-image; distractors
- [x] `providers/pollinations.ts`: request, zod schema, `402` + `Retry-After` handling, cache, instant fallback to `rules`, provider mark on the question
- [x] accuracy gate, rejection and fallback to `rules`
- [x] `pipeline.ts`: five quizzes, `generation_runs` written per stage
- [x] topic screen: generation, progress across the five quizzes, statuses, facts
- [x] editor: edit question and options, save, `state: edited`, `readiness: ready`, validation

**Acceptance:** five different quizzes are created for a topic; every question shows its source and quote; edits survive a reload; on failure the failed stage is visible with a Retry button.

### M3 — Playthrough and result `☑`
- [x] `scoring.ts` + tests
- [x] player: one question at a time, media, difficulty indicator, feedback
- [x] adaptive selection of the next question from `adaptation_state`
- [x] result screen: score, mechanic rule, review, source links
- [x] `attempts` / `attempt_answers` recording

**Acceptance:** a quiz can be played to the end; the score matches the mechanic rule; an edited question appears in the next playthrough.

### M4 — Adaptation `☑`
- [x] `adapt/state.ts`: defaults, bounds, read and write
- [x] `adapt/signals.ts`: the player signal — `difficulty_bias` from the average accuracy of stored attempts
- [x] `adaptation_events`, before → after log, effect block in the UI
- [x] adaptation reset

**Acceptance:** after playthroughs whose average accuracy leaves the 40–80% band the log contains entries with reasons; `/adaptation` shows the parameters, their effect in words and the log; reset returns every parameter to its initial value and is logged too.

### M5 — Polish and handover `☑`
- [x] responsive from 360 px, verified contrast
- [x] skeletons, error screens, empty states on every screen
- [x] `pnpm test` green (feed rules, generation, scoring, adaptation)
- [x] screenshots in `docs/screenshots/`
- [x] full README: run, verification, data, logic, external services, limitations, adaptation parameters, their initial values and change rules, where state lives and how to reset it
- [x] `docs/ai-history/` — AI work history
- [x] check that no keys or personal data are present
- [x] shared class sets: `components/ui/` for the page shell, the eyebrow, the panel and actions — or `@utility` where the markup differs

**Acceptance:** the §9 scenario passes end to end on a clean clone.

---

## 9. Verification scenario

1. Open the feed → see why a topic is popular: views, trend, rank.
2. Pick a topic → review the source materials: sources with links, media with licenses, facts.
3. Press "Generate 5 quizzes" → see five different quizzes with statuses.
4. Play one quiz → see the result and the review with source links.
5. Fix a question in the editor → save → mark "ready to publish".
6. Play again → the edit is applied; the Adaptation screen shows the parameters and the before → after entries of the attempts that moved them.
7. Press "Reset adaptation" → parameters return to their initial values and the reset event is logged.
8. Extra: `DATA_MODE=fixtures` or no network → the app keeps working.

## 10. Deliverables

- Repository with the source code and a commit history per stage.
- `docs/screenshots/` — screenshots of the main screens. No public deployment is required: the app runs locally.
- `README.md` — run, verification, data, logic, external services, known limitations; adaptation parameters, initial values, change rules; where state is stored and how to reset it.
- `README.md` explains the key decisions in code and design: why this architecture, why `rules` plus AI, why this adaptation scheme — so implementation questions can be answered and the project can be demonstrated.
- `README.md` explains how to switch to real requests instead of fixtures: `DATA_MODE=live` and `LLM_PROVIDER=pollinations` (no key needed) in `.env.local`, following `.env.example`. For offline work the repository ships sample responses in `data/fixtures/`.
- `docs/ai-history/` — readable AI work history; files are numbered by stage, part of the conversation is condensed, debugging is described step by step.

## 11. Risks and limitations

| Risk | Mitigation |
|---|---|
| The Wikipedia top list is polluted by service pages | topic-fitness filter: the `ns` field of the extract, the title rule for lists and calendar pages, at least one usable file and a lead of 200 characters; the 800-character rule guards fact extraction |
| Rules generation quality depends on the article | accuracy gate, minimum fact threshold, empty state suggesting another topic |
| Pollinations: 1 request / 45 s per IP, `402 FREE_LIMIT` possible | instant fallback to `rules`, provider mark on every question, "Generate with AI" button with a countdown |
| Wikimedia answers `429` to a parallel burst — measured `Retry-After: 39` s on 2026-12-11 | every request passes one serial gate (`lib/sources/throttle.ts`), and a `429` closes only that host for the time its `Retry-After` names (backoff when the header is absent); the User-Agent names the repository; responses are cached (ranking and trend 6 h, extract 24 h, media 7 days); retries back off | a run at concurrency 3 with the old User-Agent skipped 23 candidates and stored nothing; later the same day 12 topics were stored with 21 new requests and no `429`; a cold run with no spacing on 2026-12-11 sent 62 requests in 13.8 s and met no `429` |
| `node:sqlite` is experimental in Node 22 and prints an `ExperimentalWarning` on start | only the documented subset is used (`DatabaseSync`, `exec`, `prepare`, `run`, `get`, `all`); the warning is expected and described in the README |
| Live data changes between runs | fixtures for a stable demo |

## 12. Project rules

1. After each stage, update §8 (statuses) and commit.
2. Keys and personal data never enter the repository; only `.env.example` is committed.
3. Plan changes are made directly in the affected sections.
4. Facts in questions are never invented: every question has a source and a quote.
5. Every screen is checked in both wide and narrow layouts.
6. Every failure reaches the user: a toast for an action, an error panel for a page. A `catch` either rethrows or returns `ActionResult` and logs the original error.

