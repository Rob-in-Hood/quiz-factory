/** Shown while the wiki answers: the heading is already on screen, so only the panels breathe. */
export function TopicMaterialsSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-2">
      <p className="text-sm leading-relaxed text-muted">
        Читаем материалы темы: источники и изображения.
      </p>
      <div aria-hidden="true" className="flex animate-pulse flex-col gap-6">
        <div className="h-40 rounded-card bg-surface shadow-card" />
        <div className="h-96 rounded-card bg-surface shadow-card" />
      </div>
    </div>
  );
}
