/** The first visit reads the wiki, so the page shows its shape while the materials arrive. */
export default function TopicLoading() {
  return (
    <main
      aria-busy="true"
      className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col gap-10 px-4 py-10 sm:px-8 sm:py-16"
    >
      <p className="text-sm leading-relaxed text-muted">
        Читаем материалы темы: источники и изображения.
      </p>

      <div aria-hidden="true" className="flex animate-pulse flex-col gap-4">
        <div className="h-3 w-16 rounded bg-inset" />
        <div className="h-12 w-2/3 rounded bg-inset" />
        <div className="h-4 w-1/2 rounded bg-inset" />
      </div>

      <div aria-hidden="true" className="grid animate-pulse items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex flex-col gap-6">
          <div className="h-40 rounded-card bg-surface shadow-card" />
          <div className="h-96 rounded-card bg-surface shadow-card" />
        </div>
        <div className="h-64 rounded-card bg-surface shadow-card" />
      </div>
    </main>
  );
}
