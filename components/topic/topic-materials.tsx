import { notFound } from "next/navigation";
import type { Topic } from "../../lib/db/repo";
import { runAction } from "../../lib/errors";
import { loadTopicPage } from "../../lib/topic";
import { ErrorPanel } from "../ui/error-panel";
import { MediaPanel } from "./media-panel";
import { SourcesPanel } from "./sources-panel";

/** Часть, которая может обращаться к вики: она стримится в страницу, пока заголовок уже виден. */
export async function TopicMaterials({ topic }: { topic: Topic }) {
  const result = await runAction(`load topic ${topic.id}`, () => loadTopicPage(topic.id));
  if (!result.ok) {
    return <ErrorPanel error={result.error} />;
  }

  const view = result.data;
  // Обновление ленты может удалить строку между двумя чтениями; экран «не найдено» всё равно верен.
  if (view === null) notFound();

  return (
    <>
      <SourcesPanel sources={view.sources} />
      <MediaPanel media={view.media} />
    </>
  );
}
