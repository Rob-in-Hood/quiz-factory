import Link from "next/link";
import { Eyebrow } from "@/components/ui/eyebrow";
import { PageShell } from "@/components/ui/page-shell";

export default function NotFoundPage() {
  return (
    <PageShell className="max-w-3xl justify-center gap-6">
      <Eyebrow>404</Eyebrow>
      <h1 className="font-secondary text-3xl leading-tight font-medium text-ink sm:text-4xl">
        Страница не найдена
      </h1>
      <p className="max-w-xl text-base leading-relaxed text-muted">
        Возможно, ссылка устарела. Вернитесь к списку популярных тем — там всё на месте.
      </p>

      <Link
        href="/"
        className="w-fit action-secondary"
      >
        На главную
      </Link>
    </PageShell>
  );
}
