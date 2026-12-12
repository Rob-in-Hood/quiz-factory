import { notFound } from "next/navigation";
import type { Topic } from "../../lib/db/repo";
import { loadTopicPage } from "../../lib/topic";
import { MediaPanel } from "./media-panel";
import { SourcesPanel } from "./sources-panel";

/** The part that may read the wiki: it streams into the page while the heading is already visible. */
export async function TopicMaterials({ topic }: { topic: Topic }) {
  const view = await loadTopicPage(topic.id);

  // A feed refresh can drop the row between the two reads; the not-found screen is still correct.
  if (view === null) notFound();

  return (
    <>
      <SourcesPanel sources={view.sources} />
      <MediaPanel media={view.media} />
    </>
  );
}
