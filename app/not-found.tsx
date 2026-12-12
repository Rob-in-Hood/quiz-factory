import Link from "next/link";

export default function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col justify-center gap-6 px-4 py-10 sm:px-8">
      <p className="text-xs font-medium uppercase tracking-widest text-accent">404</p>
      <h1 className="font-secondary text-3xl leading-tight font-medium text-ink sm:text-4xl">
        Страница не найдена
      </h1>
      <p className="max-w-xl text-base leading-relaxed text-muted">
        Возможно, ссылка устарела. Вернитесь к списку популярных тем — там всё на месте.
      </p>

      <Link
        href="/"
        className="w-fit rounded-ticket border border-line px-4 py-2 text-sm font-semibold text-ink transition ease-snappy hover:border-accent"
      >
        На главную
      </Link>
    </main>
  );
}
