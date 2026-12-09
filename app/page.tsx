export default function TopicFeedPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col gap-10 px-4 py-10 sm:px-8 sm:py-16">
      <header className="flex flex-col gap-3 border-b border-rule pb-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-accent">Темы</p>
        <h1 className="font-secondary text-4xl leading-tight text-ink sm:text-6xl">
          Quiz Factory
        </h1>
        <p className="max-w-2xl text-base text-muted">
          Популярные темы из Википедии, пять викторин на каждую тему и сложность, которая
          подстраивается под игрока.
        </p>
      </header>

      <section className="flex flex-col gap-4">
        <h2 className="font-secondary text-2xl text-ink">Популярное сейчас</h2>
        <article className="flex flex-col gap-2 rounded-ticket border border-dashed border-rule bg-paper-raised p-6 sm:p-8">
          <h3 className="font-secondary text-xl text-ink">Лента пока пуста</h3>
          <p className="max-w-xl text-sm text-muted">
            Здесь появятся темы с объяснением популярности: просмотры, динамика за неделю и место
            в рейтинге Википедии.
          </p>
        </article>
      </section>

      <footer className="mt-auto border-t border-rule pt-4 text-xs text-muted">
        Источники: Википедия · Викимедиа Коммонс
      </footer>
    </main>
  );
}
