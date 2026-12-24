import Link from "next/link";
import { QUIZ_GENERATION_STATES, QUIZ_READINESS } from "../../lib/consts";
import type { EditorQuestion, EditorQuizHeader, QuizIssue } from "../../lib/editor";
import { formatQuestionCount } from "../../lib/format";
import { Panel } from "../ui/panel";
import { DIFFICULTY_LABELS, PROVIDER_LABELS, READINESS_LABELS } from "../ui/quiz-labels";
import { Skeleton } from "../ui/skeleton";
import { EditorControls } from "./editor-controls";
import { QuestionCard } from "./question-card";

/** Образец текста, который держит заголовок, пока викторина читается. */
const SAMPLE = {
  quiz: "Что это за тема?",
  meta: "Лёгкая · 5 вопросов · правила · черновик",
};

const CARDS = [0, 1];

type Props = {
  quiz?: EditorQuizHeader;
  topic?: { id: number; title: string };
  questions?: readonly EditorQuestion[];
  issues?: readonly QuizIssue[];
  loading?: boolean;
};

/** Экран редактора: одна и та же разметка, пока викторина читается и когда она уже пришла. */
export function EditorScreen({
  quiz,
  topic,
  questions = [],
  issues = [],
  loading = false,
}: Props) {
  const edited = quiz?.generationState === QUIZ_GENERATION_STATES.edited;
  const readiness = quiz?.readiness ?? QUIZ_READINESS.draft;
  const topicTitle = topic?.title ?? "";

  let meta = "";
  if (quiz) {
    meta = `${DIFFICULTY_LABELS[quiz.difficulty] ?? "сложность не указана"} · ${formatQuestionCount(questions.length)} · ${PROVIDER_LABELS[quiz.provider]} · ${READINESS_LABELS[quiz.readiness]}${edited ? " · изменена" : ""}`;
  }

  return (
    <>
      <nav className="text-sm">
        <Skeleton loading={loading} className="w-fit" placeholder="← Зимнее солнцестояние">
          {topic ? (
            <Link
              href={`/topics/${topic.id}`}
              className="text-muted underline-offset-4 transition-colors ease-snappy hover:text-accent hover:underline"
            >
              ← {topicTitle}
            </Link>
          ) : (
            <span className="text-muted">← {topicTitle}</span>
          )}
        </Skeleton>
      </nav>

      <header className="flex flex-col gap-3">
        <p className="text-xs font-medium uppercase tracking-widest text-accent">Редактор</p>
        <Skeleton loading={loading} placeholder={SAMPLE.quiz}>
          <h1 className="max-w-3xl font-secondary text-4xl leading-[1.1] font-medium text-ink sm:text-5xl">
            {quiz?.title}
          </h1>
        </Skeleton>
        <Skeleton loading={loading} placeholder={SAMPLE.meta}>
          <p className="text-sm leading-relaxed text-muted">{meta}</p>
        </Skeleton>
      </header>

      <EditorControls
        quizId={quiz?.id ?? 0}
        readiness={readiness}
        issues={issues}
        loading={loading}
      />

      <section className="flex flex-col gap-4">
        <h2 className="font-secondary text-2xl leading-tight font-medium text-ink">Вопросы</h2>

        {loading ? (
          <ul className="flex flex-col gap-4">
            {CARDS.map((slot) => (
              <li key={slot}>
                <QuestionCard issues={[]} loading />
              </li>
            ))}
          </ul>
        ) : questions.length === 0 ? (
          <Panel as="section" className="flex flex-col gap-2 p-5 sm:p-6">
            <h3 className="font-secondary text-xl leading-tight font-medium text-ink">
              В викторине нет вопросов
            </h3>
            <p className="max-w-xl text-sm leading-relaxed text-muted">
              Сгенерируйте новый набор на странице темы: новые вопросы появятся в новой викторине.
            </p>
          </Panel>
        ) : (
          <ul className="flex flex-col gap-4">
            {questions.map((question) => (
              <li key={question.id}>
                <QuestionCard
                  question={question}
                  issues={issues.filter(
                    (issue) => "questionId" in issue && issue.questionId === question.id,
                  )}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
