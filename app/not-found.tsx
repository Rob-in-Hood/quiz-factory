import Link from "next/link";

export default function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col justify-center gap-6 px-4 py-10 sm:px-8">
      <p className="text-xs font-semibold uppercase tracking-widest text-accent">404</p>
      <h1 className="font-secondary text-3xl leading-tight text-ink sm:text-5xl">
        Страница не найдена
      </h1>
      <p className="max-w-xl text-base text-muted">
        Возможно, ссылка устарела. Вернитесь к списку популярных тем — там всё на месте.
      </p>

      <Link
        href="/"
        className="w-fit rounded-ticket border border-rule px-4 py-2 text-sm font-semibold text-ink transition ease-snappy hover:border-accent"
      >
        На главную
      </Link>
    </main>
  );
}
