# AI work history · Part 5 — playthrough and result (2026-12-23)

Project: Quiz Factory — a working prototype.
Format: check → result → decision. No keys or personal data are stored.

## 1. Task

Stage M3 from `docs/plan.md`: scoring, the player, the adaptive selection of the next question, the result screen and the recording of attempts.

## 2. Subtasks and commits

| Subtask | Branch (PR) | Commits (2026-12-23) |
|---|---|---|
| Scoring | `playthrough-and-result` (#14) | `b771578` `lib/scoring.ts` and `SCORING`; `4cca92d` plan update |
| Player | `quiz-player` (#15) | `229d93c` player page, `lib/player.ts`, `lib/player-quiz.ts`, `components/player/quiz-player.tsx` |
| Adaptive selection | `adaptive-selection` (#16) | `e77c144` `lib/adapt/select.ts`, `lib/adapt/state.ts`, `ADAPTATION` constants |
| Result screen | `result-screen` (#17) | `f0e9992` `/play/[quizId]/result`, `lib/player-run.ts`, `lib/result.ts`, `components/player/media-credit.tsx`, `quiz-result.tsx` |
| Attempts | `attempt-recording` (#18) | `0a90060` `finishAttemptAction`, `lib/attempt.ts`, `lib/db/attempts.ts`; `a8d8019` the play link as a button and a pointer cursor; `5a005a5` the regenerate action removed from the editor |

The stage branch `playthrough-and-result` was merged by PR #14 (`0868f0a`).

## 3. What the stage does

- `lib/scoring.ts`: `scoreAnswer`, `maxAnswerPoints`, `summarizeAttempt`, `scorePercent`, `paysDifficultyBonus`; no Node imports, because the player formats points too.
- `lib/player.ts` (player types) and `lib/player-quiz.ts` (`loadPlayerQuiz`: the quiz, its topic, sources, file credits and the adaptation parameters in one read).
- `lib/adapt/select.ts`: `initialProgress`, `recordAnswer`, `targetDifficulty`, `pickNextQuestion` — the player loop; `lib/adapt/state.ts` reads the parameters from the global scope of `adaptation_state`.
- `lib/player-run.ts`: the finished run the browser keeps (`savePlayerRun`, `readPlayerRun`) with a shape guard; `lib/result.ts`: `buildQuizResult` — the score and the review of every answer.
- `lib/attempt.ts` (`recordAttempt`) and `lib/db/attempts.ts` (`saveAttempt`, `listAttempts`, `readAttemptAccuracy`); `app/play/actions.ts` exposes `finishAttemptAction`.
- Screens: `app/play/[quizId]/page.tsx`, `app/play/[quizId]/result/page.tsx`, `components/player/player-screen.tsx`, `quiz-player.tsx`, `result-screen.tsx`, `quiz-result.tsx`, `media-credit.tsx`; the quiz row on the topic page carries «Играть →».

## 4. Decisions

- Scoring: a correct answer is worth one point; the mixed quiz adds 0.5 when the question's own difficulty is above the target it was asked at; the attempt is `score / total × 100` rounded to a whole percent; the result screen prints the rule of the applied strategy.
- The player reads the quiz once: the answer is evaluated in the browser, and the feedback shows the verdict, the correct option, the quote, the source link and the picture credit; the credit of the question picture appears only after the answer, because a caption or a file page names the topic.
- The next question is the unused one nearest to the target difficulty; equal distances keep the stored order. An attempt starts at `ability_start`; two correct answers in a row raise the ability by `step_up`, a mistake lowers it by `step_down`, and both restart the streak; `difficulty_bias` moves the target; the ability, the target and the stored bias are clamped to their bounds. The parameters are read from `adaptation_state`; their writing belongs to M4.
- «Завершить» stores `{quizId, answers}` in `sessionStorage` (each answer's option, the target it was asked at and the time spent) and opens `/play/[quizId]/result`; the page scores the run with `summarizeAttempt` and reviews every question with the chosen and the correct option, the points, the quote, the source link and the credit; a page without a stored run of that quiz shows «Результат не найден» and offers the playthrough. The stored entry is checked by the guard in `lib/player-run.ts`, not by zod.
- The same «Завершить» sends the quiz, the answers, the time spent and the start and finish times to `finishAttemptAction`: the server recomputes the correctness, the target difficulty of every answer, the score, the accuracy and `final_difficulty` from the stored quiz and the global `adaptation_state`, then writes one `attempts` row and its `attempt_answers` rows in the order the answers were given; a foreign question or option, an empty run and a finish before the start are refused. The result screen still reads the browser run, so a failed record shows a toast with «Повторить» and the result opens anyway.
- Generation starts only on the topic screen: the editor has no regenerate action, and its empty state points to the topic page.
- Types and scoring used by client components (`lib/player.ts`, `lib/result.ts`, `lib/scoring.ts`, `lib/adapt/select.ts`) stay free of Node imports.

## 5. Checks

| Check | Result |
|---|---|
| `pnpm test` (2026-12-24) | 421 tests in 45 files green; this stage: `scoring.test.ts` 8, `player-quiz.test.ts` 5, `player-run.test.ts` 6, `result.test.ts` 6, `attempt.test.ts` 5, `db/attempts.test.ts` 3, `adapt/select.test.ts` 12, `adapt/state.test.ts` 11 |
| Player, 2026-12-23 | `lib/player-quiz.test.ts` 4 tests (order, source link, media credit, null without a file or a quiz), 343 tests green, `pnpm build` passes (`/play/[quizId]` 3.35 kB, 115 kB First Load JS); live check with `DATA_MODE=fixtures LLM_PROVIDER=rules`: «Играть →» led to `/play/1`; «Вопрос 1 из 2» and «Сложность: лёгкая» showed; a wrong option showed «Неверно», «Правильный ответ: …», the quote, the source link, the file credit and «Следующий вопрос»; a correct option showed «Верно»; «Завершить» showed «Викторина пройдена» and «Сыграть ещё раз» returned to question 1; a text quiz and «Верно или миф» rendered without a figure; an empty quiz showed «В викторине нет вопросов»; `/play/999` and `/play/abc` answered `404`; `scrollWidth = innerWidth = 360` at 360 px |
| Adaptive selection, 2026-12-23 | `lib/adapt/select.test.ts` 12 tests, `lib/adapt/state.test.ts` 5, `player-quiz.test.ts` 5 (361 total); build (`/play/[quizId]` 3.77 kB, 115 kB First Load JS); the five questions of «Хардкор» with difficulties 1, 2, 3, 3, 2 were asked in the order 2 → 2 → 3 → 1 → 3 with «Сложность:» medium, medium, hard, easy, hard; a wrong answer on the hard question sent the next one to easy; «Сыграть ещё раз» restarted from the medium question; `/play/1` with equal difficulties kept the stored order; the generated quizzes hold five questions of one difficulty each |
| Result screen, 2026-12-23 | `lib/result.test.ts` 6, `lib/player-run.test.ts` 6, `lib/format.test.ts` 3 added (376 tests green); build (`/play/[quizId]` 3.56 kB, `/play/[quizId]/result` 2.94 kB, 117 kB First Load JS); «Разминка» right, wrong, right, right, wrong showed «60%», «3 из 5 баллов · верных ответов: 3 из 5», «Правило начисления: 1 балл за каждый верный ответ.», five cards with «Верно»/«Неверно», «+1 балл»/«0 баллов», the quote and the source link; a reload kept the result; «Сыграть ещё раз» returned to «Вопрос 1 из 5»; «Хардкор» with four right answers and one mistake showed «86%», «6 из 7 баллов», the mixed rule and «+1,5 балла», and the picture question showed its file with the credit; `/play/1/result` with the run of quiz 5 showed «Результат не найден»; `/play/999/result` and `/play/abc/result` answered `404` |
| Attempts, 2026-12-23 | `lib/db/attempts.test.ts` 3 tests, `lib/attempt.test.ts` 5 (384 total); build (`/play/[quizId]` 3.62 kB, 118 kB First Load JS); «Разминка» of «Зимнее солнцестояние» (wrong, right, right, right, wrong) wrote one attempt with `score = 3, total = 5, accuracy = 0.6, final_difficulty = 1` and five answers with `is_correct` 0, 1, 1, 1, 0 and `difficulty_at` 2, 1, 1, 2, 2; an edit of question 1 appeared in the next playthrough and its attempt held `score = 2, accuracy = 0.4` with `difficulty_at` 2, 2, 1, 1, 1 |
| Editor without regenerate, 2026-12-23 | 384 tests green, build (`/editor/[quizId]` 3.16 kB, 117 kB First Load JS); `/editor/2` kept «Готовность к публикации», the three checks, the readiness button and the question cards, and «Перегенерировать набор» was gone; `/topics/32` kept «Сгенерировать 5 викторин» |

## 6. Stage state

M3 acceptance checked on 2026-12-23: a quiz can be played to the end, the score matches the mechanic rule, and an edited question appears in the next playthrough. The facts above come from `docs/plan.md` §2 rows 56–61, from `git log` and from `git show --stat`.
