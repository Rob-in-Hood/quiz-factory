# AI work history · Part 4 — generation and editor (2026-12-22 – 2026-12-23)

Project: Quiz Factory — a working prototype.
Format: check → result → decision. No keys or personal data are stored.

## 1. Task

Stage M2 from `docs/plan.md`: five quizzes per topic — fact extraction, the `rules` and `pollinations` providers, the accuracy gate, the generation pipeline with `generation_runs`, generation on the topic screen, and the question editor with readiness checks.

## 2. Subtasks and commits

| Subtask | Branch (PR) | Commits (2026-12-22 – 2026-12-23) |
|---|---|---|
| Fact extraction | `rules-provider` (#8) | `e266ded` `facts.ts` with `facts.test.ts`; `7d0d1bc` plan update |
| Rules provider | `rules-provider` (#8) | `31d2857` cloze, true or myth, guess by image; `distractors.ts` |
| Pollinations provider | `pollinations-provider` (#9) | `66eac61` request, answer mapping, instant rules fallback; `c792b76` `errorMessage` in `lib/helpers.ts` |
| Accuracy gate | `accuracy-gate` (#10) | `d267c5b` shared gate and rejection reasons |
| Pipeline | `generation-pipeline` (#11) | `f9a47de` five templates, `pipeline.ts`, `run.ts`, the repository split by entity |
| Topic screen | `topic-generation` (#12) | `fc45e05` `QuizSetsPanel`, `FactsPanel`, `lib/topic-quizzes.ts` |
| Editor | `question-editor` (#13) | `b886fa5` editor page, actions, `lib/editor.ts`, `lib/editor-quiz.ts`, `db/questions.ts`, `db/quiz-sets.ts` |

The stage branch `generation-and-editor` was merged by PR #7 (`d99bf3e`).

## 3. What the stage does

- `lib/generate/facts.ts`: `extractFacts` reads the full article text; an article shorter than 800 characters is rejected with `short_text`; sentences of 60–220 characters become facts with the exact sentence in `snippet`, a section (`lead` before the first heading, `body` after it) and a type inferred from the content (`date`, `number`, `entity`, `statement`).
- `lib/generate/templates.ts`: `QUIZ_TEMPLATES` — the five quizzes (`guess_by_image` 1, `lead_facts` 1, `cloze_numbers` 2, `true_or_myth` 2, `mixed` 3) with their parts; `mechanicMix` builds the `mechanic_mix` column.
- `lib/generate/distractors.ts`: a year, a count, a quoted title or a proper name becomes the blank; wrong values come from the same material and the same type, and counts stay within one magnitude (`RULES.magnitudeRatio = 10`); `collectNames` and `namesAnotherTopic` serve guess-by-image.
- `lib/generate/providers/`: `types.ts` (drafts and the request), `shared.ts` (prompt prefixes, `arrangeOptions`, `truthOptions`, `selectFacts`), `rules.ts`, `pollinations.ts` (request, reply check, cache, cooldown), `pollinations-prompt.ts` (system prompt and facts), `pollinations-answer.ts` (zod schema of the reply and mapping to drafts).
- `lib/generate/gate.ts`: `checkAccuracy` and `filterAccurate` — one gate for both providers.
- `lib/generate/pipeline.ts`: `generateQuizSet` runs `sources → facts → questions → media`; `run.ts` writes the `generation_runs` rows (`runStage`, `recordQuizRun`); `error.ts` carries `reason`, `stage` and `subject`. `quizzes.ts` builds one quiz from the template parts and names the provider of each question.
- `lib/db/`: `facts.ts`, `quiz-sets.ts`, `quizzes.ts`, `questions.ts`, `runs.ts`; `repo.ts` re-exports the repository split by entity. `lib/topic-quizzes.ts` reads the sets newest first with question counts and the failed stage of the newest set.
- `lib/editor.ts` (`validateQuiz`, `exactlyOneCorrect`, `QuizReadinessError`, editor types) and `lib/editor-quiz.ts` (`loadEditorQuiz`).
- Screens: `components/topic/quiz-sets-panel.tsx`, `components/topic/facts-panel.tsx`, `components/ui/stage-labels.ts`, `app/topics/actions.ts`; `app/editor/[quizId]/page.tsx`, `app/editor/actions.ts`, `components/editor/editor-controls.tsx`, `components/editor/question-card.tsx`.

## 4. Decisions

- Facts are read again on every run from the full article text (`fetchTopicExtract` with `full: true`), so a question always cites the text the wiki holds now; the stored facts are replaced as a set.
- Provider order is `pollinations` (primary) → `rules` (fallback); `LLM_PROVIDER` selects, and a value outside the list is a config error. Each question carries its provider, and a quiz counts as written by rules when any of its questions came from rules.
- `pollinations`: `POST https://text.pollinations.ai/openai` with `model: openai-fast`, one request builds one quiz, the reply is validated by a zod schema and cached for a day. One attempt with a 15 s timeout; `402` and `429` close the host for `Retry-After` or 45 s; a timeout, `402`, invalid JSON or a reply the gate turns away hands the quiz to rules at once. The prompt carries the facts, so the quote and the source always come from the database; a question that cites a fact or a file outside the request is dropped.
- `rules`: plain code with no model — cloze, true-or-myth and guess-by-image questions built from the stored facts and gallery files.
- Accuracy gate: the source quote must prove the question — a cloze answer and every number of the prompt stand in the quote; a true statement is the quote itself; a myth differs from the quote and keeps its numbers inside the material; a guess-by-image question names the topic and shows a file of the gallery. A rejected question keeps its reason (`ACCURACY_REJECTION_REASONS`); an AI reply with nothing usable falls back to rules with `invalid` when nothing mapped and `inaccurate` when the gate turned the questions away.
- Pipeline: every stage writes a `generation_runs` row (`ok` keeps the time it took, `failed` keeps the reason); a set starts `pending` and ends `ready` or `failed`, and a failure keeps the quizzes already saved and rethrows so the screen can name the stage. A quiz with no questions stops the run with `no_questions` and names the quiz; the `media` stage checks that every shown file belongs to the topic gallery and has a licence.
- The topic screen runs one generation: the button starts the run, five placeholders stand for the five quizzes while it waits, and the sets below show their statuses. Only the newest failed set names its stage, because a `generation_runs` row belongs to a topic, not to a set.
- Editor: the source quote and its link stay read-only; the editor changes the question wording, the option texts and the correct option. A real change stamps the question `edited` and the quiz `generation_state: edited` and returns readiness to `draft`; a save that changes nothing keeps both. «Ready to publish» needs at least 3 questions, a source for every question and exactly one correct option, and the action refuses otherwise with `QuizReadinessError`.

## 5. Checks

| Check | Result |
|---|---|
| `pnpm test` (2026-12-24) | 421 tests in 45 files green; this stage: `facts.test.ts` 11, `distractors.test.ts` 16, `gate.test.ts` 16, `pipeline.test.ts` 11, `quizzes.test.ts` 4, `run.test.ts` 3, `rules.test.ts` 11, `pollinations.test.ts` 16, `db/facts.test.ts` 4, `db/quiz-sets.test.ts` 4, `db/quizzes.test.ts` 4, `db/questions.test.ts` 4, `db/runs.test.ts` 3, `topic-quizzes.test.ts` 5, `editor.test.ts` 5, `editor-quiz.test.ts` 3 |
| Topic screen, 2026-12-22 (`LLM_PROVIDER=rules`) | five placeholders and «Собираем пять викторин» while the button waits, then a ready set with five quizzes, question counts, provider and readiness, and the facts panel; `lib/topic-quizzes.test.ts` 5 tests, 316 tests green, `pnpm build` passes; `scrollWidth = innerWidth = 360` at 360 px |
| Editor, 2026-12-23 (`DATA_MODE=fixtures LLM_PROVIDER=rules`) | a prompt and option edit saved and survived a reload; the database showed `questions.state = edited`, `quizzes.generation_state = edited`, `readiness = draft`; the ready mark with two questions was refused with «Викторина пока не готова к публикации»; with three questions it saved and the reload showed «готов к публикации»; editing a ready quiz returned it to draft; `/editor/1` `200`, `/editor/999` and `/editor/abc` `404`; 330 tests green; `pnpm build` passes (`/editor/[quizId]` 3.39 kB, 117 kB First Load JS); `scrollWidth = innerWidth = 360` at 360 px |

## 6. Stage state

M2 acceptance checked on 2026-12-22 and 2026-12-23: five different quizzes are created for a topic, every question shows its source and quote, edits survive a reload, and a failed stage is visible with a Retry button. The facts above come from `docs/plan.md` §2 rows 54–55, from `git log` and from `git show --stat`.
