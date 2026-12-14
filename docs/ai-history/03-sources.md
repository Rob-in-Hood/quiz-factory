# AI work history · Part 3 — sources (2026-12-09)

Project: Quiz Factory — a working prototype.
Format: check → result → decision. No keys or personal data are stored.

## 1. Task

Stage M1, first subtask: the source layer `lib/sources/wikimedia.ts` — daily ranking, 7-day trend, extract, media with licences; timeouts, retries, disk cache. No screens yet.

## 2. Environment checks

| Check | Result |
|---|---|
| Node / pnpm | Node 22.23.5, pnpm 9.1.0 |
| Type check | `tsc --noEmit` exits 0 |
| Tests | `pnpm test` — 31 tests in 2 files, green |
| Live responses | 2026-12-09, `ru.wikipedia` and `commons.wikimedia.org`, captured in `data/cache/` |

## 3. What the layer does

- `lib/sources/wikimedia.ts`: `fetchTopPageviews`, `fetchDailyViews`, `fetchTopicTrend`, `fetchTopicExtract`, `fetchTopicMedia`, `computeTrend`, `retryDelayMs`, `assertWikiProject`, `WikimediaError`.
- `lib/sources/media.ts`: `imageinfo` schema, `mapMediaItem`, `isUsableMedia`, `rankMedia`, `toCommonsTitle`, `leadFileTitle`, `fileTitleKey`, `topicWords`, `cleanMediaUrl`.
- `lib/types.ts`: `TopArticle`, `PageviewsTop`, `DailyViews`, `TopicTrend`, `TopicExtract`, `TopicMediaItem` — shared by the layers.
- `lib/sources/cache.ts`: one JSON file per request URL, hashed name, entry version.
- `lib/consts.ts`: paths, User-Agent, Wikimedia endpoints, request policy, cache TTL, trend rule, media policy. Modules keep only schemas and patterns.

## 4. Decisions

- A ranking day that is not published yet is remembered for 15 minutes, so a second call does not repeat the `404`.
- `Retry-After` is cut at 5 s and reported through `retryAfterMs`; a longer server request would freeze a render.
- A response that does not match the schema is not retried: the same body would come back.
- `imageinfo` pages are mapped one by one: a page without a thumbnail or without a licence is dropped, not the batch.
- The lead file from `pageimages` is always a candidate, even outside the first 15 images, and comes first.
- The rest is ranked by an explainable rule: file name mentions the topic → caption mentions it → API order.
- Days without data are zeros, so the trend compares whole days.
- `trendPct` is a fraction and comes with `hasBaseline`: «no baseline» is not «+0%».
- `utm_*` is stripped from media URLs, so `UNIQUE (topic_id, thumb_url)` stays stable.
- Every error carries `kind` (`timeout | network | http | schema | cache | missing | config`) and `retryable`.
- A broken cache directory stops the call instead of being ignored.

## 5. Checks

| Check | Result |
|---|---|
| Trend on the cached series of «Сталин, Иосиф Виссарионович» | `views7d = 104858`, `trendPct = 2.4092`, `hasBaseline = true`, `recentMean = 24211.3`, `previousWeekMean = 7101.7` |
| Media for the same article, cached `prop=images` plus a live `imageinfo` run | 50 image files → 15 candidates → 14 usable; the article portrait is first with `Public domain` and an author from Commons; a file whose name contains «Сталин» is second |
| Licences in that run | `Public domain`, `CC BY-SA 3.0`, `CC BY-SA 3.0 de`, `CC BY-SA 4.0` |
| A page with `thumburl: null` | dropped alone, the other files are returned |
| `Retry-After: 3600` | delay 5 000 ms |
| Second `fetchTopPageviews` after an unpublished day | the day is not requested twice |
| `prop=images` order | alphabetical, so the portrait sits on position 47 of 50 — hence the lead candidate |

## 6. Review corrections (2026-12-09)

| Finding | Change | Check |
|---|---|---|
| The lead portrait never reached `imageinfo`: the candidate window cut the alphabetical list | the lead file is added before the window and ranked first | live run: the portrait is first |
| Media order followed the alphabet, so congress and insignia photos came first | `rankMedia` with topic stems from the title and the caption | tests: lead, then name match, then caption match, then the rest |
| One page with `thumburl: null` failed the whole batch after 3 retries | nullish schema fields, per-page drop, schema errors are not retried | test: one bad page, one request |
| `Retry-After` was used as a sleep without a limit | `maxRetryAfterMs = 5_000` | test: 3 600 s → 5 s |
| `trendPct = 0` hid a missing baseline, and a short series compared unequal windows | `hasBaseline`, zero-filled days, sorted input | tests: 3 days → no baseline; a gap day stays a zero |
| `PageviewsTop.date` came from the request | the payload date wins | test: 404 on the newest day, the label matches the body |
| An unpublished day was requested again on every call | in-memory negative cache for 15 minutes | test: the day is requested once |
| Thumbnails kept `utm_*` parameters, which threatened the media uniqueness | `cleanMediaUrl` | test: no `utm_` in the result |
| Author came with `Template:` prefixes and hidden duplicates | `cleanAuthor` | tests: `Template:Photo studio` → `Photo studio`; a hidden repeat becomes one name |
| The project was validated only for the Action API | `assertWikiProject` on every entry point | test: an unsupported project fails before a request |
| `imageinfo` chunks ran one after another | `Promise.allSettled`, a failed chunk costs its own files only | test: 5 files survive a failed chunk |
| Errors carried no machine-readable kind | `WikimediaError.kind` | tests: `config`, `missing`, `schema` |
| The plan claimed «4 usable files» | re-measured: 14 usable, 6 with the default limit | plan §2, §6.1 |

## 7. Stage state

M1 is still in progress. Left in M1: the popularity formula with `breakdown_json`, the «fits as a topic» filter, the topic feed with a sparkline, the topic page, fixtures and the error screen with Retry.

## 8. Error surfacing (2026-12-09)

Requirement: no silent failures, every error visible to the user in plain Russian.

- `lib/errors.ts`: `toAppError` is total — a `WikimediaError` kind, SQLite, zod, an expired session and an unknown exception each become an `AppError` with a title, a message and `retryable`. `runAction(label, work)` logs the original error and returns `ActionResult` instead of throwing at the client.
- `lib/types.ts`: `ErrorKind`, `AppError`, `ActionResult`.
- `components/toast/`: a provider, a viewport and a pure store. Errors stay until dismissed, success and info fade out; identical messages are deduped for 3 s; the stack is capped at 4; `useToast()` outside the provider throws; Escape closes the newest toast; a failed retry is reported as a toast too.
- `app/error.tsx`, `app/global-error.tsx`, `app/not-found.tsx`: a failure never leaves a blank screen, and the reason is logged with its digest.
- Interface copy moved to Russian, `lang="ru"`; code comments and documentation stay English.

| Check | Result |
|---|---|
| `pnpm test` | 55 tests green: 19 wikimedia, 14 media, 13 errors, 9 toast store |
| `pnpm build` | compiled, types checked, 5 static pages |
| First build attempt | failed: `node:path` in `lib/consts.ts` reached the client bundle through the toast store; the import was replaced with a string path and the build passed |
| Browser check, 1280 px | an error toast at the bottom right: title, message, a close button with `aria-label` and «Повторить»; `role="alert"` |
| Browser check, 360 px | the toast spans 16–344 px with no horizontal scroll (`scrollWidth = innerWidth = 360`), the bottom edge stays inside the viewport |
| Toast behaviour | «Повторить» closes the toast and shows nothing when the retry succeeds; Escape closes the newest toast; success and info disappear after 4 s, the error stays |
| `/no-such-page` | `404` with the Russian panel and a link home; the console shows only the expected 404 response for the navigation |
| `pnpm dev` | starts after `pnpm reset`, logs `[db] SQLite ready`; the browser console has no script errors |

## 9. Popularity formula (2026-12-10)

Stage M1, second subtask: `lib/popularity.ts` and its vitest suite. The feed, the topic-fitness filter and the topic page stay for the next subtasks.

- `lib/popularity.ts`: `computePopularity`, `PopularityTopic`, `PopularityBreakdown`, `PopularityResult`. No Node imports — only `lib/consts.ts`.
- `lib/consts.ts`: `POPULARITY` — weights `0.5 / 0.3 / 0.2`, `trendClamp: 1`, `rankScale: 100`, `precision: 4`.
- Scoring: views — min–max over the batch (`0` without a spread, negative counts cut at zero); trend — `clamp(trendPct, −1, 1) / 2 + 0.5`; rank — `clamp(1 − rank/100, 0, 1)`, and `null` adds nothing.
- The score is a 0..1 fraction rounded to four decimals, as `trendPct` is; `breakdown` keeps the weighted contributions, so the three numbers add up to the score.

| Check | Result |
|---|---|
| Red step | `pnpm test`: `Cannot find module './popularity'`, the other 55 tests green |
| Green step | `pnpm test`: 66 tests in 5 files, 11 of them popularity |
| Worked example by hand | `views7d [9000, 4000, 1000]`, `trendPct [0.5, 0, −0.5]`, `rank [10, 50, 250]` → `0.905 / 0.4375 / 0.075` |
| Weights from plan §6.1 | term contributions `0.5 / 0.201 / 0.198` for one topic |
| Trend clamp | cached `trendPct = 2.4092` → `0.3`; `−3` → `0`; `0` → `0.15` |
| Rank | `null` → `0`, `250` → `0`, `1` → `0.198` |
| No spread | equal views → `0` for both; a single topic → `0.405`; an empty batch → `[]` |
| Breakdown | `views + trend + rank` equals `popularity` to four decimals on a cached series |
| Type check | `tsc --noEmit` exits 0 |
| Compatibility with the database layer | a scratch file assigned `PopularityBreakdown` to `Breakdown` and to `TopicInput["breakdown"]`: `tsc --noEmit` exit 0, the file was removed after the check |
| Build | `pnpm build`: compiled, types checked, 5 static pages, exit 0 |

## 10. Topic-fitness filter (2026-12-10)

Stage M1, third subtask: `lib/sources/fitness.ts` and its vitest suite. The feed, the topic page and the fixtures stay for the next subtasks.

- `lib/sources/fitness.ts`: `isServiceTitle`, `checkTopicFit`, `filterFittedTopics`. No Node imports and no network — the caller passes the title, the lead extract and the usable media count.
- `lib/consts.ts`: `TOPIC_FIT` — `minLeadChars: 200`, 23 namespace prefixes in Russian and English, `список ` / `list of ` starts, `main page` / `заглавная страница` titles.
- `lib/types.ts`: `TopicFitReason` (`service_page | short_lead | no_media`), `TopicFitCheck`, `TopicFitInput`.
- Name first, then the lead, then the files; `filterFittedTopics` keeps the ranking order.
- The calendar rule matches the whole title only, so «8 марта (фильм)» stays an article.
- The 800-character rule sits in fact extraction (§6.2): the feed checks the lead a card shows, the questions are built from the full text.

| Check | Result |
|---|---|
| `pnpm test` | 94 tests in 6 files green, 28 of them fitness |
| `tsc --noEmit` | exit 0 |
| Live ranking of `ru.wikipedia` for 2026-12-08 | 1000 titles; the name rule rejects 35 and keeps none of the service-like titles; rejected: rank 1 «Заглавная_страница», 2 «Служебная:Поиск», 4 «Список_умерших_в_2026_году», 17 «Файл:Home_page_of_the_site_iMGSRC.RU.png», 19 «8_декабря», 60 «Википедия:Признаки_сгенерированности_текста», 135 «Категория:Персоналии_по_алфавиту» |
| Lead and full text of the measured candidates | «Фрейндлих» 860 / 34 126, 6 files; «Супонев» 433 / 11 301, 0; «Германика» 371 / 8 885, 1; «Сталин» 2 770 / not fetched, 6; «Иванов» 1 132 / not fetched, `429`; «IMGSRC.RU» 954 / 3 471; «Матч за звание чемпиона мира по шахматам 2026» 466 / 14 604, 2; «Сталин (сериал)» 201 / 5 861, 0; «RuTracker.org» 308 / 22 052; «Mr._Credo» `429` / `429` |
| The 200-character guard | all nine measured leads pass, the smallest is 201; «Супонев» and «Сталин (сериал)» drop on `no_media` |
| Rate limit | the first unpaused run stopped on `HTTP 429` after two articles; the next run paused 4 s between calls and finished in 104 s |
| Top for 2026-12-09 | `HTTP 404`, «data … not loaded yet» — the fallback to 2026-12-08 worked as designed |

The numbers above are the state before the review; §11 and §12 record the changes.

## 11. Review corrections (2026-12-10)

- The namespace rule was incomplete: `обсуждение:` never matched «Обсуждение участника:…», and 19 of the 31 namespaces of `ru.wikipedia` had no entry at all. `TOPIC_FIT.namespaceNames` now holds all 31 names of `ru.wikipedia` from `siteinfo&siprop=namespaces` plus the English names of the same namespaces — 55 entries; the module builds `<name>:` once.
- `filterFittedTopics` dropped the reason, while plan §6.1 keeps it for the feed → `partitionTopics` returns `{ fitted, rejected }`, every rejected candidate carries `reason`.
- `isServiceTitle` also rejected lists and calendar pages → `isExcludedTitle`.
- `mediaCount` → `usableMediaCount`: the raw `prop=images` list holds up to 50 files and may have none usable.
- `CALENDAR_PAGE` moved above its users; the JSDoc no longer claims the filter sorts the feed.
- Two new tests: no configured entry is dead, every configured entry is lowercase.

| Check | Result |
|---|---|
| `pnpm test` | 102 tests in 6 files green, 36 of them fitness |
| `tsc --noEmit` | exit 0 |
| `pnpm build` | exit 0, 3 static routes |
| Every namespace | a `<name>:Пример` title is rejected for all 31 namespaces of `ru.wikipedia` and all 29 of `en.wikipedia`, names from `siteinfo` on 2026-12-10 |
| Cached ranking 2026-12-08 | still 35 of 1000 rejected and 965 kept; the 17 real articles with a colon stay |
| Calendar pages of a holiday | «1 мая» answers «121-й день года» and «9 мая» «129-й день года» (`extracts`, 2026-12-10), so the calendar rule covers holidays named by date |

## 12. Namespace from the response (2026-12-10)

Second pass on the third subtask: the namespace rule reads the `ns` field instead of a list of names.

- `lib/types.ts`: `TopicExtract.namespaceId` and `TopicFitInput.namespaceId`; a namespace page is no longer told by its title.
- `lib/sources/wikimedia.ts`: `ns` in the extract schema and in the mapping.
- `lib/sources/fitness.ts`: `checkTopicFit` rejects `namespaceId !== 0`; `isExcludedTitle` keeps the landing, list and calendar rules and works as the free pre-filter before a request.
- `lib/consts.ts`: `TOPIC_FIT.namespaceNames` removed, 55 entries.
- Code comments no longer point to plan sections; the rule is in the global `AGENTS.md`. The last two references went from `lib/popularity.ts` and its test.

| Check | Result |
|---|---|
| `pnpm test` | 102 tests in 6 files green, 35 fitness and 20 wikimedia |
| `tsc --noEmit` | exit 0 |
| `pnpm build` | exit 0, 3 static routes |
| Namespace in the response | `Служебная:Поиск` → `ns: -1`, `Википедия:Контакты` → `4`, `Сталин, Иосиф Виссарионович` → `0`; `ВП:Контакты` resolves to `Википедия:Контакты` with `ns: 4` |
| Missing page | `SomeNonExistentTitle12345` → `ns: 0`, `missing: true`, so `ns` stays required in the schema |
| Aliases | 22 namespace aliases of `ru.wikipedia` on 2026-12-10; 20 of them were missing from the removed list, `ns` covers all 22 |
| Cached ranking 2026-12-08 | 35 of 1000 rejected: 19 by the name rule and 16 by `ns`; the 17 real articles with a colon stay with `ns: 0` |

## 13. Topic feed (2026-12-11)

Stage M1, fourth subtask: the feed with cards, sparkline and the popularity breakdown. The
topic page, fixtures and the Retry panel stay for the next subtasks.

- `lib/db/migrations/001-initial-schema.sql`, `002-feed-columns.sql`, `lib/db/migrate.ts`:
  numbered `.sql` steps applied in order of `PRAGMA user_version`. `lib/db/schema.sql` was
  removed, because the current schema is the sum of the steps.
- `lib/feed.ts`: `selectCandidates`, `summarizeLead`, `buildSnapshot`, `refreshFeed`,
  `loadFeed`. The snapshot is written by `saveFeed` in one transaction; a topic that left
  the ranking leaves the feed.
- `lib/format.ts`, `lib/sparkline.ts`, `components/feed/{topic-card,popularity-breakdown,sparkline,feed-skeleton}.tsx`;
  `app/page.tsx` renders the feed inside a `Suspense` boundary and rebuilds it only when
  the snapshot is missing or older than six hours.
- `lib/consts.ts`: `TOPIC_FEED` (12 cards, 40 candidates, one request at a time, 250 ms
  pause, 6 h freshness), `MEDIA.countWindow`, a User-Agent that names the repository.
- `fetchTopicMedia` takes an optional `candidates` window: the feed needs a count, not a
  gallery, so it asks for one `imageinfo` chunk instead of three.

### Checks

| Check | Result |
|---|---|
| `pnpm test` | 144 tests in 10 files green; 5 migration, 12 feed, 18 formatting, 6 sparkline |
| `tsc --noEmit` | exit 0 |
| `pnpm build` | exit 0, `/` is server-rendered on demand |
| Migration on the existing v1 database | `[db] applied migrations 2`, `PRAGMA user_version = 2`, no reset |
| Live feed | 12 topics stored, ranking of 2026-12-09, first card «Сталин, Иосиф Виссарионович», `popularity 0.8436`, `breakdown` sums to the score |
| Rendered page | 12 `<article>`, 12 sparklines, the reason line «111 197 просмотров за 7 дней · +5% за неделю · №7 в ru.wikipedia» |
| 1280 px and 360 px | no horizontal scroll (`scrollWidth = innerWidth = 360`), console has no warnings or errors |

### Rate limit (the failure that shaped the subtask)

| Step | Result |
|---|---|
| First run, 3 requests in flight, old User-Agent | `HTTP 429` from `wikimedia.org/rest_v1` and from Commons `imageinfo`; 23 candidates skipped, 0 topics stored |
| Response headers of a rejected request | `HTTP/2 429`, `retry-after: 39` |
| Reason in the API documentation | `API:Etiquette`: «Set an informative User-Agent string with contact information, or you may be IP-blocked without notice»; «Make your requests in series rather than in parallel» |
| Project policy before this subtask | `Retry-After` is cut at 5 s, so a 39 s request became a 5 s wait and a second refusal |
| After the change | serial requests, 250 ms pause between candidates, User-Agent with the repository address |
| Re-run | 12 topics, 21 new requests, no `429`, page in about 40 s with a partly warm cache; 8 sequential probes at 1 s intervals answered `200` |

Known gap: a run with an entirely cold `data/cache/` was not measured end to end. The
successful run reused responses cached by the failed attempt, so the cold path is expected
to cost roughly 50 requests and to take about a minute.

## 14. Feed design pass (2026-12-11)

Second half of the fourth subtask: the feed looked dated for reasons that were measurable, not
matters of taste — five type sizes in one card, three spacing steps, Playfair on Cyrillic at
20–24 px, and a palette that carried no hierarchy.

- **Two families, one job each.** The serif stays for headings — removing it was my proposal and
  the owner kept it — so `--font-secondary` (Playfair Display) is back on `h1`, `h2` and the card
  title, at weight 500 and never below 20 px; `--font-primary` is now Mulish.
- **The body family: Mulish.** Four candidates were rendered on the real feed at the same sizes
  and text on 2026-12-11 — Inter, Manrope, Mulish and Raleway. Inter read as the default Tailwind
  product, Manrope as the tightest and most technical, and Raleway lost stroke weight at 12–14 px,
  exactly where the metric labels live. Mulish won: a geometric humanist close to Avenir's
  character that keeps its weight on Cyrillic at small sizes. Only OFL families with a `cyrillic`
  subset were candidates — Figtree, a common modern choice, carries no Cyrillic in its
  `METADATA.pb`, and Avenir is a commercial Linotype typeface.
- **Fonts on disk.** Mulish ships as four woff2 subsets from the Google Fonts build
  (`mulish-cyrillic`, `mulish-cyrillic-ext`, `mulish-latin`, `mulish-latin-ext`) with their
  `unicode-range`, 94 KB against 352 KB for the single Inter file; Playfair Display is one static
  woff2 at weight 500 (`PlayfairDisplay-Medium.woff2` from the upstream repository, 85 KB, Latin and
  Cyrillic in one file, so it needs no `unicode-range`). `inter-variable.woff2` was removed.
  `OFL-Mulish.txt` and `OFL-Playfair-Display.txt` sit next to the files — the licence requires it,
  and the repository carried neither.
- **Palette and surfaces** (`app/globals.css`): `canvas #f4f1ec`, `surface #ffffff`,
  `inset #f1ede6`, `ink #1b1815`, `muted #6f6a61`, `line #e7e2d9`, accent unchanged `#a8432a`,
  `accent-soft #f6e7e0`; `--radius-card` 12 px and `--shadow-card`; a card has no border.
- **Score on a 0–100 scale** (`formatScore`): `84 из 100` instead of a bare `0,84`. The weighted
  shares left the card and belong to the topic page, so one screen never mixes shares of the
  score with the share of the formula's maximum.
- **Card** (`components/feed/topic-card.tsx`): the rank as a printed number instead of a 12 px
  badge, the title, a lead clamped to three lines, `StatList` with two equal columns (views,
  trend), a full-width sparkline with its day range, and the score row. The sentence
  «111 197 просмотров за 7 дней · +5% за неделю · №7 в ru.wikipedia» is gone: it mixed a count,
  a percent and a rank on one line and repeated what the breakdown printed a second time.
- **Sparkline** draws the last 7 days (`TREND.weekDays`) and prints the range («3–9 дек»), so
  the line, the label and `views7d` describe the same period; the band is `w-full` with a
  280×40 viewBox, so at 360 px it cannot hang alone in a row.
- **Layout**: `max-w-6xl`, two columns from 1024 px with `items-start`, 20 px inside a card and
  16 px between cards.
- **Shared blocks**: `components/ui/panel.tsx` and `components/ui/stat.tsx`.
- **Removed**: `components/feed/popularity-breakdown.tsx`, and `formatViews`, `formatRank`,
  `formatTrend`, `formatPopularityReason`, `formatShare`, `formatPopularity`. The weighted
  breakdown returns on the topic page, where its shares are the only percentages on screen.

| Check | Result |
|---|---|
| `pnpm test` | 141 tests in 10 files green; `lib/format.test.ts` holds 15, four of them for the day range |
| `tsc --noEmit` | exit 0 |
| `pnpm build` | exit 0, `/` still server-rendered on demand, First Load JS 103 kB — unchanged, the charts ship no client JS |
| Contrast (WCAG, computed) | on a card: ink 17.68:1, muted 5.37:1, accent 6.00:1; muted on the canvas 4.77:1; a card against the canvas 1.13:1, hence the shadow |
| 1280 px | two columns; measured 20 px between card blocks and 16 px between cards |
| 360 px | `scrollWidth = innerWidth = 360`, no element crosses the viewport, console has no messages |
| Fonts | both faces report `loaded` (`document.fonts.check` → `true` for Mulish and for Playfair Display); computed styles: `h1`/`h2`/`h3` → Playfair Display, `p`/`dd` → Mulish |
| Old tokens | `grep` for `font-secondary`, `bg-paper`, `border-rule` finds nothing |

## 15. Empty feed snapshot (2026-12-11)

The first review of the fourth subtask found that `saveFeed` returned before its `DELETE` when the
snapshot was empty, so a day without a suitable topic kept yesterday's rows while `refreshFeed`
still overwrote the ranking date: old cards under a new date.

- `lib/db/repo.ts`: the empty branch now runs `DELETE FROM topics WHERE project = ?` inside the
  same transaction, so the day clears its project and leaves other projects alone.
- `lib/db/client.ts`: `useDatabase(db)` points the repository at another connection, so a test can
  run against `openDatabase(":memory:")` with the migrations applied — the repository was not
  testable before.
- `lib/db/repo.test.ts`: five tests — a snapshot is stored and read back with its series, an empty
  day clears the feed, a topic that left the ranking is dropped, another project's rows survive,
  and a repeated save of the same page keeps one row and the same id.

| Check | Result |
|---|---|
| Red before green | with the old early return restored, «clears the feed when the day gives no topic» fails (1 failed, 4 passed); with the fix 5 of 5 pass |
| Freshness | `lib/feed.test.ts`: two loads inside six hours send one ranking request, a load after the mark expires sends a second |
| `pnpm test` | 146 tests in 11 files green |
| `tsc --noEmit` | exit 0 |
| `pnpm build` | exit 0 in an isolated copy of the project, so a running `next dev` keeps its own `.next` |

Freshness followed the stored cards, so an empty day was rebuilt on every request after it. It now
comes from `feed_refreshed_at:<project>`: `loadFeed` reads the mark written by the last refresh, so
an empty day is fetched once and then served from the database for six hours. The key is per
project — otherwise a switch of `WIKI_PROJECT` would inherit the other feed's age and show an empty
page until the mark expires. `lib/feed.test.ts` mocks the source layer and runs on an in-memory
database; its times are relative to `Date.now()`, because `refreshFeed` stamps the real clock and a
fixed date in the past made the mark look younger than zero.

## 16. Lead rules in one place (2026-12-11)

The same review found the second defect: `loadCandidate` repeated the namespace, title and lead
rules of `checkTopicFit` by hand, and checked `extract.extract.length` where the filter checks
`lead.trim().length`. A lead of 205 characters with ten spaces in front passed the feed's copy, so
the candidate bought three requests and was rejected afterwards.

- `lib/sources/fitness.ts`: `checkLead(input: TopicLeadInput)` holds the namespace, title and lead
  rules and returns `TopicLeadCheck` (`service_page | short_lead` — everything but `no_media`);
  `checkTopicFit` delegates to it and only adds the media rule.
- `lib/feed.ts`: `loadCandidate` calls `checkLead` with the extract and no longer imports
  `TOPIC_FIT`; the media and trend requests are unreachable for a page the lead rules reject.
- Tests: two in `lib/sources/fitness.test.ts` (the lead check ignores the media count; it measures
  the lead without padding) and one in `lib/feed.test.ts` (a padded lead spends no media or trend
  request).

| Check | Result |
|---|---|
| Red before green | with the old `.length` rule restored, «spends no media and trend request on a lead that is only padding» fails: the candidate reached `fetchTopicMedia`, the mock returned nothing and `loadCandidates` threw |
| `pnpm test` | 151 tests in 11 files green |
| `tsc --noEmit` | exit 0 |

## 17. Request throttle instead of a pause (2026-12-11)

The fourth subtask spaced the feed with a fixed `TOPIC_FEED.pauseMs = 250` between candidates.
Reviewing it showed two holes: the number was never measured, and the unit was wrong — a candidate
costs up to four requests (extract → images → imageinfo → trend), so the traffic was bursts of four
with a pause between bursts, while a rate limiter counts requests. A first attempt replaced it with
an adaptive interval (250 ms start, ×2 on a `429`, ×0.8 on success); that only multiplied the
guesses: five invented numbers instead of one, plus a single counter shared by three hosts with
different limits.

Final design — no interval at all:

- `lib/sources/throttle.ts`: `withSlot(host, patienceMs, work)` runs one request at a time and, if
  that host was refused, waits until the moment the server named. `refused(host, waitMs)` records
  that moment per host (`ru.wikipedia.org`, `commons.wikimedia.org`, `wikimedia.org`); nothing grows
  and nothing decays, because no rate is assumed.
- `lib/sources/wikimedia.ts`: `requestJson` sends each attempt through the slot and, on a `429`,
  closes the host for `retryDelayMs(attempt, retryAfterMs)` — the server's own number, or an
  exponential backoff when the header is missing. The wait stops at `patienceMs`
  (`HTTP.maxRetryAfterMs`, 5 s by default), so a render cannot sleep for an hour while a background
  step can pass more.
- `lib/feed.ts`: the pause and its `sleep` helper are gone; the feed only decides what to ask for.
- Tests: `lib/sources/throttle.test.ts` (host from the address, nothing waits before a refusal, one
  request in the slot, the window holds, patience stops the wait, another host stays free),
  `retryDelayMs` keeps the server's number, and a `429` through `fetchTopPageviews` must actually
  wait.

| Check | Result |
|---|---|
| Red before green | without `refused(...)` the `429` test fails («expected 34 to be greater than or equal to 90»); with it the retries wait ~100 ms and the test passes |
| Cold run without spacing | 62 requests in 13.8 s: 34 to `ru.wikipedia.org`, 15 to `commons.wikimedia.org`, 13 to `wikimedia.org`; every answer `200`, no `429`, 12 topics stored |
| `pnpm test` | 158 tests in 12 files green |
| `tsc --noEmit` | exit 0 |

Measured on 2026-12-11: a cold run in a copy of the project (`refreshFeed`, empty `data/cache`) sent
62 serial requests, the shortest gap between two of them was 64 ms, and no host refused anything.
So at this volume the preemptive pause was not needed. This says nothing about another IP or a bigger
run, which is why the `429` path stays as it is.


## 18. Review leftovers (2026-12-11)

The last pass over the fourth subtask closed the small defects the review named.

- `TopicFitInput.usableMediaCount: number` became `hasUsableMedia: boolean`: the feed asks for one
  file (`limit: 1`), so the value is a flag and the name now says so.
- `loadCandidates` lost the `Promise.allSettled` batch and runs a plain loop with `try/catch`;
  `TOPIC_FEED.concurrency` went with it.
- `refreshFeed` prints one line — stored, rejected and the rejected reasons — so a day that gave
  fewer topics than expected can be explained from the console instead of guessed at.
- `MEDIA.countWindow <= MEDIA.imageInfoChunk` is a test now: more than one chunk would mean a second
  request per candidate.
- `Breakdown` and `PopularityBreakdown` were two names for one value. The type moved to
  `lib/types.ts`; the repository reads the three terms and treats a row written before the breakdown
  existed (`{}`) as zeros.
- `listMigrations(dir)` and `migrate(db, dir)` take the directory, so `lib/db/migrate.test.ts` covers
  a gap in the numbering, a file name without a number, and a failed step that rolls back and keeps
  the previous version.
- Playfair Display moved from a 300 KB variable `.ttf` to one 85 KB static woff2 at weight 500 — the
  only weight headings use. The upstream repository ships full glyph sets per weight, so Latin and
  Cyrillic stay in one file and no `unicode-range` is needed.
- The settings keys left over from before the per-project ones (`feed_ranking_date`,
  `feed_refreshed_at`) were deleted from `data/quiz-factory.db`.
- Trend display: above +100 % the card prints a factor (`×22`), below it a percent, and a drop a
  percent — «+2102 %» read as a defect and buried the views number. `formatTrendValue` holds the
  rule and `lib/format.test.ts` pins `21.02 → ×22`, `28.69 → ×29,7`, `1 → +100%`, `−0.72 → −72%`.

| Check | Result |
|---|---|
| `pnpm test` | 162 tests in 12 files green |
| `tsc --noEmit` | exit 0 |
| Playfair, one file | `document.fonts.check('500 40px "Playfair Display"')` → `true`; «Сталин» measures 143.89 px against Georgia's 125 and «Quiz Factory» 231.56 against 209.95, so the glyphs come from the webfont |

## 19. Second review of the fourth subtask (2026-12-12)

Review of the committed feed found four defects and one dead API. The feed rules, the funnel order
and the throttle stay as they were.

- **A redirect and its target took two slots.** `loadCandidate` now marks the resolved
  `extract.title` in a `seen` set and returns `null` for the second copy, so a page listed twice
  costs one request instead of four and keeps one place in `TOPIC_FEED.limit`.
- **The snapshot and the freshness mark are one transaction.** `saveFeed` plus the two
  `setSetting` calls run inside `transaction()`, which nests through a savepoint.
- **`FeedView.refreshed` is gone.** Nothing but the tests read it, and a boolean cannot say when
  the snapshot was built; the time is the `feed_refreshed_at:<project>` setting, and `loadFeed`
  serves it when a screen asks for it.
- **`durationMs` reached the log.** `[feed] N stored, M rejected in T ms` is written by the call
  that measured it, so a cold run explains itself without a second look.
- **The card shows the file the media gate accepted.** `fetchTopicMedia` returned one usable file
  whose licence, author and page were thrown away while the card rendered `pageimages`' thumbnail,
  which no rule had checked. Migration `003-lead-media.sql` adds `lead_media_json`;
  `TopicInput.leadMedia` holds that file, `asLeadMedia` reads it back (`'null'` is the default of
  old rows), and the card prints `next/image` at 64 px with «Иллюстрация: автор · лицензия ·
  Викисклад». `lead_image_url` stays: it is the article's own lead image and belongs to the topic
  page.
- `lib/db/migrate.test.ts`: the fixture that simulates a version-1 database now also drops
  `lead_media_json`, and the row it keeps reads back `'null'`.
- **A failed refresh no longer empties the screen.** `loadFeed` keeps the stored cards and writes the
  reason to the log; only a first run with nothing stored lets the error through to `app/error.tsx`.
- **The card says which number is which.** The corner carried the daily ranking position without a
  caption, so a feed ordered by score read as unsorted (`16, 4, 9, 6`). The corner now prints the
  position in the feed with the visible label «в ленте», and the ranking position joined the two
  inputs of the score as «Место в суточном рейтинге». `StatList` takes `columns`, and a value sits at
  the bottom of its cell (`mt-auto`), so three numbers share one line even when a label wraps. The
  position takes the heading face — «Playfair Display» at weight 500, the only weight the shipped
  woff2 has — and the title's size (`text-xl`, `text-2xl` from `sm`); the header aligns by baseline,
  so the number stands on the title's first baseline, measured within half a pixel at 1280 px and
  0.3 px at 360 px, while the picture keeps its top edge with `self-start`.
- **One height per row, and everything below the text lines up.** The grid keeps `stretch` (no
  `items-start`), so a pair of cards is as tall as its taller half, and the free space sits above the
  statistics (`mt-auto` on `StatList`): the statistics, the sparkline and the score row line up inside
  the row. `auto-rows-fr` was tried and dropped — `fr` sizes every track of the grid at once, so a
  pair of two short cards was stretched to the tallest card of the whole feed.

| Check | Result |
|---|---|
| `pnpm test` | 171 tests in 12 files green; `feed` 20, `repo` 8, `migrate` 8 |
| `tsc --noEmit` | exit 0 |
| `pnpm build` | exit 0 in an isolated copy of the project; `/` still server-rendered on demand, First Load JS 107 kB — 4 kB more than §14, the `next/image` chunk |
| Migration on the existing database | `PRAGMA user_version` 2 → 3, no reset; the 12 stored topics keep their rows and read `lead_media_json = 'null'` |
| Image hosts in the cache | `thumb.wikimedia.org` 78 and `upload.wikimedia.org` 70 `thumburl` values — both are in `images.remotePatterns`, so `next/image` accepts the real URLs |
| Backfill without network (00:11) | A one-off script over `data/cache/` filled 4 of 12 rows: the other 8 missed the cached extract response. A second pass took the lead file name from the stored `lead_image_url` instead and filled the rest, 12 of 12; the script was deleted afterwards |
| Rendered page, 1280 px (00:13) | 12 `<article>`, 12 `<img>` with 10 loaded at once and 2 still lazy, one credit each: «Иллюстрация: Ivan Shagin · Public domain · Викисклад», «Иллюстрация: Alexander Khanin · CC BY-SA 4.0 · Викисклад» |
| Optimizer | `/_next/image?url=…&w=64&q=75` → `200`, 1322 bytes; 13 entries in `.next/cache/images` |
| Card at 1280 px (00:22) | «1 в ленте», three labelled values `113 169 / −22% / 16`; `scrollWidth = innerWidth = 1280` |
| Card at 360 px (00:22) | `scrollWidth = innerWidth = 360`, nothing crosses the viewport; «Место в суточном рейтинге» wraps to three lines and all three values still share one baseline |
| Room for a value at 360 px | a stat cell is 85 px and «113 169» at 18 px fills it exactly — a seven-digit weekly count would not fit |
| Rows at 1280 px (00:34) | pairs 1/2, 3/4, 5/6 and 9/10 are 420 px and pairs 7/8 and 11/12 are 387 px; inside a pair both cards share one height, the statistics sit at 184 px or 151 px and the score row at 345 px or 312 px |
| Cards at 360 px (00:34) | one column, so each card takes its own height — 363, 391 and 418 px — and nothing overlaps |

Open: the optimised image is cached on disk (`experimental.isrFlushToDisk` defaults to `true`) and
revalidated after `max(minimumCacheTTL, upstream max-age)` (`image-optimizer.js:1016`); the floor
stays at the default 60 s, and the Wikimedia `Cache-Control` was not measured. At 360 px
`scrollWidth = innerWidth = 360`, no element crosses the viewport, and no image or credit is visible —
but the hidden cards still request their files: 10 of 12 were loaded, because `display: none` does
not stop a lazy `<img>`.

The count in §18 reads 162 for the tree it describes; a run on that tree gives 163. The figure is
left as recorded and the current number is the one above.

## 20. Topic page (2026-12-12)

Stage M1, sixth subtask: `/topics/[id]` — the popularity breakdown with its weighted terms, the sources
with links, and the media with licence and author. The scope was agreed with the owner before the work
began: the facts block and the list of quiz sets arrive with M2, because nothing writes `facts` yet and
generation does not exist.

- `lib/db/repo.ts`: `listTopicSources`, `listTopicMedia`, `saveTopicSources`, `saveTopicMedia` and the
  row types `TopicSourceInput`, `TopicSource`, `TopicMediaInput`, `TopicMedia`. Both saves are an upsert
  on `(topic_id, url)` and `(topic_id, thumb_url)` followed by a delete of the rows that left, so a source
  that stays keeps its id — the questions of M2 point at `topic_sources.id`. Each save runs in one
  transaction, so a reader never sees the list half replaced.
- `lib/topic.ts`: `loadTopicPage(id, now)` — the stored topic, its sources and its gallery. The wiki is
  asked only when the materials are missing or older than `TOPIC_PAGE.materialsTtlMs`, which is the
  extract cache TTL (24 h). A failed refresh keeps the stored rows and writes the reason to the log; only
  a first load with nothing stored lets the error through to `app/error.tsx`.
- The article row carries the lead as its `snippet` — the quote a question will cite — and the page
  prints that lead once, under the heading, so the sources panel shows two links instead of repeating
  three lines. One Commons row is the source of every file; each `topic_media` row points at it.
- `lib/consts.ts`: `TOPIC_PAGE`; `lib/format.ts`: `sharePercent`, `formatShare`, `formatContribution`,
  `formatWeight`.
- `components/topic/{popularity-panel,sources-panel,media-panel}.tsx` and `app/topics/[id]/page.tsx`.
  The card title in the feed now links to the page instead of the article: the verification scenario step
  «pick a topic» had no entry point otherwise, and the page links to the article under its heading.
- The gallery keeps `next/image` with `fill`. `sizes` stays an attribute: Next puts it into `img sizes`
  and the browser picks a `srcSet` candidate from it before layout (`get-img-props.js:108` falls back to
  `100vw`, `:545` copies it into the tag), so it repeats the grid's one breakpoint —
  `(min-width: 640px) 50vw, 100vw`. The first file takes `priority`, because Next measured it as the LCP
  and warned in the console.

| Check | Result |
|---|---|
| `pnpm test` | 189 tests in 13 files green; 7 in `lib/topic.test.ts`, 13 in `lib/db/repo.test.ts`, 22 in `lib/format.test.ts` |
| `tsc --noEmit` | exit 0 |
| `pnpm build` | exit 0 in an isolated copy of the project, so a running `next dev` keeps its own `.next`; `/topics/[id]` server-rendered on demand, First Load JS 111 kB — the same as `/` |
| Live «Сталин, Иосиф Виссарионович» (22:11) | 2 sources — the article and «Викисклад» — and 6 files; licences `Public domain`, `CC BY-SA 4.0`; authors «Ivan Shagin», «Васильев Кирилл Сергеевич (Kirill S. Vasilyev)» |
| Breakdown on screen | `79` из 100; shares 64% + 15% + 21% = 100%; contributions 0,50 + 0,12 + 0,17 = 0,79; inputs `113 169`, `−22%`, `16` — the same numbers as the card |
| Second and third load (22:12) | `topic_sources.fetched_at` stayed `22:11:23.338Z`, so no wiki request inside the day |
| 1280 px | two columns, the explanation beside the materials, 6 images with one credit each |
| 360 px | `scrollWidth = innerWidth = 360`, no element crosses the viewport, the explanation comes first |
| `/topics/999999` and `/topics/abc` | `404` with `app/not-found.tsx`, one expected console message |
| Console | 0 errors and 0 warnings after the `priority` fix |
| First load of the gallery | 3 of 6 optimiser requests answered `504`, all `200` after a reload — a transient Wikimedia timeout in the image optimiser, not the page |

## 21. The feed follows the wiki's ranking (2026-12-12)

The owner asked where the popularity formula came from and whether it is a Wikimedia rule. Checked:

- `git log -S'0.5·views' -- docs lib components` answers with two commits: `8b8aadc Add project plan and
  AI work log` — the first commit of the repository — and `e683303 Add popularity formula with tests`.
  So the formula entered the repository as a planning decision, before any code, and the documents record
  only «explainable and decomposable»: no derivation, no source.
- The API returns counts only. `GET metrics/pageviews/top/ru.wikipedia/all-access/2026/12/10` gives
  `article`, `views` and `rank` per row («Моргенштерн», 22 925, rank 3);
  `GET metrics/pageviews/per-article/ru.wikipedia/all-access/user/Москва/daily/20261201/20261205` gives
  `project`, `article`, `granularity`, `timestamp`, `access`, `agent`, `views`. No score, no composite
  metric, no trend. Both read on 2026-12-12.

Decision: the feed follows the ranking the wiki publishes, and the score becomes a caption.

- `lib/db/repo.ts`: `listTopics` orders by `rank IS NULL, rank ASC, popularity DESC, title ASC` — a ranked
  topic comes before an unranked one, and the score only breaks a tie.
- `app/page.tsx`: the line under «Популярное сейчас» says the order is the daily ranking and the score is a
  caption that does not set it.
- The card keeps the score as it was: the column now reads 62, 68, 56, 62, 62, 64, 51, 52, 52, 79, 46, 50,
  so it is visibly unsorted — the line under the heading says why, and the owner chose to keep the score
  on the card rather than move it to the topic page.
- Equal weights (`1/3` each) were measured before this change and rejected: the trend is clamped at
  ±100 %, and 9 of the 12 stored topics sit at the cap (+118 % to +2102 %), so an equal third would be a
  constant for nine of them; the order would change for 9 of 12 cards and the leader would change from
  «Сталин» (113 169 views) to «Макаревич» (51 299 views).
- A replica of the current formula, written to compare the two weightings, reproduced all 12 stored scores.

| Check | Result |
|---|---|
| `pnpm test` | 191 tests in 13 files green; `listTopics` holds 3 — the ranking order, a missing place and a tie |
| `tsc --noEmit` | exit 0 |
| `pnpm build` | exit 0 in an isolated copy of the project; `/` still server-rendered on demand, First Load JS 111 kB |
| Live feed (2026-12-12) | 12 cards in places 3, 4, 5, 6, 8, 9, 10, 11, 14, 16, 20, 21; the gaps are the rejected service pages — 1 «Заглавная_страница», 2 «Служебная:Поиск», 7 «Список_умерших_в_2026_году», 12, 13, 15, 17–19 |
| Heading line | «Темы идут в порядке суточного рейтинга Википедии. Оценка от 0 до 100 — подпись к карточке…» |
| Console | 0 errors, 0 warnings at 360 px |

## 22. The weights and the score are gone (2026-12-12)

The owner's point: one product cannot keep the score on one screen and a different story
on another, and the weights themselves ask the reader to decode a number nobody needs.
Section 21 kept the score as a caption; this removes it. Section 21 stays as recorded.

Removed:

- `lib/popularity.ts` and `lib/popularity.test.ts` — the weighted sum and its 11 tests.
- `POPULARITY` in `lib/consts.ts`; `PopularityBreakdown` in `lib/types.ts`.
- `formatScore`, `sharePercent`, `formatShare`, `formatContribution`, `formatWeight` in
  `lib/format.ts` and their 8 tests.
- `TopicInput.popularity` / `.breakdown` and the matching columns: migration
  `004-drop-popularity.sql` drops `idx_topics_popularity`, `popularity` and `breakdown_json`.
- The score row on the card; on the topic page the score, the weighted shares and the bars.
  The panel now lists the three numbers with a hint each, and the feed intro names the order.

Left untouched: one computation path for the numbers (`computeTrend` and the ranking payload),
and the same three values on both screens.

| Check | Result |
|---|---|
| `pnpm test` | 172 tests in 12 files green; 19 went with the module and the formatters |
| `tsc --noEmit` | exit 0 |
| `pnpm build` | exit 0 in an isolated copy; `/` and `/topics/[id]` server-rendered on demand, First Load JS 111 kB |
| Migration in place | the running app applied step 4 on its own restart: `PRAGMA user_version` 4, `topics` has no `popularity` or `breakdown_json`, and all 12 topics, 6 sources and 14 media rows survived |
| Live feed | 12 cards in places 3–21 with no score; the intro reads «Порядок — суточный рейтинг Википедии…» |
| Live topic page | «Просмотры за 7 дней 113 169», «Динамика за неделю −22%», «Место в суточном рейтинге №16»; no weights, contributions or shares |
| Console | 0 errors, 0 warnings |

## 23. Review fixes on the topic page (2026-12-12)

A review of §20 found six changes worth making; the owner approved them and asked for the working tree
to be split into two commits: the topic page and the removal of the score. Sections 20–22 stay as
recorded, so the numbers in §20 describe the screen of that moment.

- The article quote is the lead of the extract the page has just read (`extract.extract`), not the
  220-character summary from the feed snapshot. The page prints it once under the heading, and M2 gets a
  sentence from the source instead of a cut snapshot.
- `topic_media.position` (`005-topic-media-position.sql`) stores the place the ranking gave a file, so
  the gallery no longer freezes the order of the first read: a new lead file takes the first place.
- `saveTopicSources` matches a source by `kind`, not by `url`: a renamed article keeps its row, so
  `facts.source_id` no longer cascades away and the facts survive the rename. A raw `facts` row in
  `lib/db/repo.test.ts` checks it.
- `app/topics/[id]/loading.tsx` shows the page shape on a first visit and `generateMetadata` puts the
  topic title in the tab. A route with `loading.tsx` streams before `notFound()` is reached, so an
  unknown id now answers `200` with the not-found page and `<meta name="robots" content="noindex">`;
  without `loading.tsx` it answered `404`. The page is unchanged for a valid id.
- Two first visits to one topic share a refresh (`refreshing` in `lib/topic.ts`): the disk cache only
  helps after the first response completes.
- Copy: the Commons row reads «Викисклад · Файлы» instead of printing its own name twice, a long Commons
  author note is clamped to two lines with the full text in `title`, and captions keep three lines.
- Three comments described things that no longer exist: the score in `components/feed/topic-card.tsx`,
  the score in `lib/format.ts`, and the freshness guard in `lib/topic.ts` claimed the opposite of what
  the code does.
- `lib/db/migrate.test.ts`: the version-1 fixture now recreates `idx_topics_popularity` and drops
  `position`, so steps 4 and 5 run against a database that looks like version 1.

| Check | Result |
|---|---|
| `pnpm test` | 177 tests in 12 files green; `lib/db/repo.test.ts` 17, `lib/topic.test.ts` 10 |
| `tsc --noEmit` | exit 0 |
| `pnpm build` | exit 0 in an isolated copy; `/` and `/topics/[id]` server-rendered on demand |
| Migration in place | the running dev server applied step 5 on reload: `PRAGMA user_version` 5, `topic_media` has `position`, all 12 topics and 19 media rows kept |
| `/topics/4` | 200; tab title «Сталин, Иосиф Виссарионович — Quiz Factory»; 6 files, each with author, licence and file page; the credit reads «Ivan Shagin» / «Public domain · страница файла» |
| `/topics/1e1`, `/topics/abc` | 200 with the not-found page and `noindex` — the trade-off above |
| Stored quote | the live page still shows the quote stored at 22:11, because the materials are younger than the 24 h TTL; the new quote appears on the next daily refresh (`lib/topic.test.ts` covers the source of the quote) |
| 360 px | `scrollWidth = innerWidth = 360`, nothing crosses the viewport |
| Console | 0 errors |
## 24. The topic page keeps its 404, its images and one link (2026-12-12)

Three leftovers from the review of §20, agreed with the owner:

- `app/topics/[id]/loading.tsx` is gone. A route with a loading file streams before `notFound()` is
  reached, which is why §23 left an unknown id answering `200`. The page now reads the row and the
  stored quote from the database, checks them and only then returns the tree, where `TopicMaterials`
  awaits the wiki inside a `Suspense` boundary with `TopicMaterialsSkeleton` as the fallback. An unknown
  id answers `404` again, and the heading is on screen while the materials arrive. On the very first
  visit nothing is stored yet, so that heading carries the feed summary; the next request reads the
  stored lead.
- Wikimedia images no longer pass through `/_next/image`: the optimizer proxies the file with a hard
  7-second timeout and answered `504` for a slow file (twice on 2026-12-12, while the origin did not
  answer in 30 s), so an image disappeared while its credit stayed on screen. `MediaPanel` and
  `TopicCard` pass `unoptimized`, and the browser reads the URL the wiki returned — a `thumburl` of
  800 px or the original of a file narrower than that (`iiurlwidth: 800`), measured 827–960 px wide.
- The header no longer repeats «Статья в Википедии»: «Источники» already links the article, and
  `wikiArticleUrl` plus its two tests left with the link, because nothing else called them.

| Check | Result |
|---|---|
| `pnpm test` | 175 tests in 12 files green (two went with `wikiArticleUrl`) |
| `tsc --noEmit` | exit 0 |
| `pnpm build` | exit 0 in an isolated copy; `/` and `/topics/[id]` server-rendered on demand, First Load JS 111 kB |
| `/topics/abc`, `/topics/1e1`, `/topics/999999` | `404` with the not-found page and `noindex` |
| `/topics/4` | 200; no `_next/image` in the markup; six images load straight from `upload.wikimedia.org` and `thumb.wikimedia.org`; no article link in the header |
| Console | 0 errors; a fresh load has no warnings (one LCP warning appeared after a viewport resize in the same session) |
| 360 px | `scrollWidth = innerWidth = 360`, nothing crosses the viewport |

## 25. Offline fixtures and the error panel (2026-12-14)

The last M1 subtask: offline fixtures and an error screen with a Retry button. Agreed with the
owner: fixtures are switched on explicitly by `DATA_MODE=fixtures` — `live` does not fall back on
its own and shows the error panel instead; images stay Wikimedia CDN URLs; page failures use the
existing `runAction` / `toAppError` path rather than an ad-hoc catch with its own console line.

What was added:

- `data/fixtures/ru.wikipedia.json` — the tracked snapshot built from `data/cache/` after a live
  refresh on 2026-12-14: ranking for 2026-12-13, capture day 2026-12-14, 1000 ranked articles,
  56 extracts, 12 trend series, 42 image lists, 176 imageinfo pages (706 KB). Topic pages were
  visited during the live run, so the snapshot covers their galleries too.
- `lib/sources/fixtures.ts`: `dataMode()` (`live | fixtures`, default `live`, an unsupported value
  is a non-retryable config error), `readFixtureSnapshot`, `resolveFixture`, `fixtureBody`,
  `fixtureToday`. Responses are matched by URL and parameters, not by the current date; extracts
  and image lists are indexed by both the ranking title and the canonical page title; imageinfo
  answers only the Commons titles a chunk asks for. The snapshot is parsed once per path.
- `lib/sources/wikimedia.ts`: `requestJson` takes the fixture for a URL before the disk cache and
  never calls `fetch` or writes `data/cache/`; `parseResponse` validates both fixture and network
  bodies with the same schema; `trendToday` replaces today with the snapshot's capture day, so the
  trend window and sparkline match the capture. Fixture failures map to `kind: "config"` with
  `retryable: false`; `lib/errors.ts` now names `DATA_MODE` and `pnpm fixtures` in that message.
- `scripts/seed-fixtures.mjs` and `pnpm fixtures`: rebuild the snapshot from `data/cache/`. The
  newest trend range picks the capture day and the ranking day, the newest stored copy of each
  response wins, and keys and pages are sorted for stable diffs. The script stops with a clear
  message when the cache has no ranking or trends for the project.
- `components/ui/error-panel.tsx` and `components/ui/retry-button.tsx`; `TopicList` in
  `app/page.tsx` and `TopicMaterials` call `runAction` and render the panel with the failed stage
  «источники» while the header stays in place. `app/error.tsx` renders the same panel with the
  `reset` callback; `RetryButton` refreshes the segment otherwise. «Повторить» appears only when
  `retryable` is true.
- Tests: `lib/sources/fixtures.test.ts` (13 tests: mode validation, URL resolution, snapshot files,
  a clean in-memory database built from the committed snapshot with `fetch` stubbed to fail,
  config errors without network) and a `DATA_MODE` message check in `lib/errors.test.ts`.

| Check | Result |
|---|---|
| Live refresh that fed the snapshot | `[feed] 12 stored, 5 rejected in 18081 ms { service_page: 1, no_media: 3, short_lead: 1 }`; 12 topic pages answered `200` with 1–6 files each |
| `pnpm test` | 189 tests in 13 files green; `lib/sources/fixtures.test.ts` 13, `lib/errors.test.ts` 14 |
| `tsc --noEmit` | exit 0 (including `scripts/seed-fixtures.mjs` under `checkJs`) |
| `pnpm build` | exit 0 in an isolated copy; `/` and `/topics/[id]` server-rendered on demand, First Load JS 111 kB |
| Clean copy, `DATA_MODE=fixtures` | 12 stored, 5 rejected in 102 ms; no `data/cache/` created; `/topics/1` `200` with 6 files; ranks 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 16, 19 |
| Production `next start` from fixtures | 12 stored in 72 ms; `/topics/1` `200` with 6 files |
| Fixture screens in the browser | 12 cards; 6 figures each with author, licence and «страница файла»; 0 console errors and warnings; `scrollWidth = innerWidth = 360` at 360 px |
| Error screen, forced network failure | «Источник не ответил», «Этап: источники», «Повторить»; the click logged another `[action] load feed`; an unknown project (`404`) rendered the panel without «Повторить» |
| Fixture failure | missing snapshot or unknown URL → `kind: "config"`, `retryable: false`, `fetch` not called |

M1 acceptance checked: the feed shows 12 real topics with views and trend, every file shows
licence, author and file page, and the fixture path works with no network. M1 is closed in
`docs/plan.md` §8; the next stage is M2.

## 26. Review fixes for fixtures and the error panel (2026-12-14)

Review of §25 found ten issues; all were fixed, including a shared plain-JS module for the
duplicated title/path helpers (the owner chose the module over leaving the duplication).

- `lib/sources/source-keys.mjs`: `wikiTitleKey`, `fileTitleKey`, `perArticleTitle` shared by
  `media.ts` (`fileTitleKey` re-exported), `fixtures.ts` and `scripts/seed-fixtures.mjs`.
  `pnpm fixtures` then deduplicated snapshot keys: 43 extracts, 37 image lists, 176 imageinfo pages,
  666 266 bytes (was 56 / 42 / 176 in 706 KB).
- `lib/consts.ts`: `RUN_STAGES = { sources: "sources", ... } as const` and `RunStage` derived from
  its values; `AppError.stage?: RunStage`. `lib/errors.ts` uses `RUN_STAGES.sources` for source
  failures only; config, SQLite and unknown failures carry no stage. The SQLite message is neutral
  for reads and writes («Проблема с базой данных»).
- `toAppError` maps `FixtureError` directly and through `WikimediaError.cause`; messages follow
  `reason` (`config`, `file`, `missing`, `schema`), so a broken snapshot blames the local file while
  `WIKI_PROJECT` keeps its own text. `ErrorKind` gained `config`.
- `fixtureFailure` turns a schema mismatch into `FixtureError("schema")`; malformed URLs go through
  one `parseFixtureUrl` in `resolveFixture` and `fixtureBody` and raise `FixtureError`; unused
  `isFixtureMode` removed; `trendToday` no longer puts «fixtures» into the console text.
- `ErrorPanel`: `showHomeLink` hides the home link on `/`, `titleAs` accepts `h3` for the feed and
  keeps the original `h1` sizes in `app/error.tsx`; stage and label come from `error.stage` and
  `RUN_STAGES`. `TopicList` and `TopicMaterials` pass no stage; the `runAction` comment was updated.
- Tests: frozen trend window with fake time set to 2026-12-20 (daily is 10 days ending
  `capturedOn − 1`), broken snapshot body → non-retryable config error with no `fetch` and a
  `toAppError` message about the snapshot, malformed URL, fixture reasons and stage assertions.
  The «Retry hidden when retryable is false» branch has no component test stack and is checked
  manually.

| Check | Result |
|---|---|
| `pnpm test` | 195 tests in 13 files green (`fixtures.test.ts` 16, `errors.test.ts` 17) |
| `tsc --noEmit` | exit 0 |
| `pnpm fixtures` | 43 extracts, 37 image lists, 176 imageinfo pages, 666 266 bytes |
| `pnpm build` | exit 0 in an isolated copy; First Load JS 111 kB |
| Production fixture start | 12 stored, 5 rejected in 63 ms; `/topics/1` `200` with 6 files; no `data/cache/` |
| Home error, forced network failure | `h3 «Источник не ответил»`, «Этап: источники», only «Повторить», no «На главную» |
| Config error (`DATA_MODE=offline`) | «Ошибка в настройках», message names `DATA_MODE`, no stage and no panel buttons |

## 27. String sets as constant objects (2026-12-15)

Every application enum uses a constant object so its values have one definition:

- `lib/consts.ts`: `ERROR_KINDS`, `WIKIMEDIA_ERROR_KINDS`, `FIXTURE_ERROR_REASONS`,
  `TOPIC_FIT_REASONS`, `TOPIC_SOURCE_KINDS`, `DATA_MODES`, `TOAST_TONES`, alongside `RUN_STAGES`;
  each type (`ErrorKind`, `WikimediaErrorKind`, `FixtureErrorReason`, `TopicFitReason`,
  `TopicSourceKind`, `DataMode`, `ToastTone`) is derived from its object, and
  `DEFAULT_DATA_MODE = DATA_MODES.live`.
- `FEED_SETTINGS` in `lib/feed.ts` and `COMMONS_SOURCE` in `lib/topic.ts` lost their unused
  `export`.
- Production code uses `RUN_STAGES.sources`, `ERROR_KINDS.config`, `DATA_MODES.fixtures`,
  `TOPIC_SOURCE_KINDS.article`, `WIKIMEDIA_ERROR_KINDS.schema` and the other object values instead
  of string literals. `lib/sources/fitness.ts` excludes `no_media` from `TopicLeadCheck` through
  `typeof TOPIC_FIT_REASONS.no_media`. Tests keep literal expectations as contract checks.
- `PanelElement` in `components/ui/panel.tsx` stays a tag union: it selects HTML elements, not a
  domain value shared between layers.

| Check | Result |
|---|---|
| `pnpm test` | 195 tests in 13 files green |
| `tsc --noEmit` | exit 0 |
| `pnpm build` | exit 0 in an isolated copy; First Load JS 111 kB |


