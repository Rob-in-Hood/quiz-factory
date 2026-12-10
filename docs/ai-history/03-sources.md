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
