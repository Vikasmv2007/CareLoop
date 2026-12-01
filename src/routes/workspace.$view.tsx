import { createFileRoute } from "@tanstack/react-router";
import { WorkspaceView } from "@/components/careloop/workspace";
import { en, type TextKey } from "@/lib/careloop/translations";
export const Route = createFileRoute("/workspace/$view")({
  head: ({ params }) => {
    const label = params.view in en ? en[params.view as TextKey] : "Care workspace";
    const title = `${label} | CareLoop`;
    const description = `CareLoop ${label.toLowerCase()} — hospital care-continuity demo with fictional patient records.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "robots", content: "noindex, nofollow" },
      ],
    };
  },
  component: WorkspaceRoute,
});
function WorkspaceRoute() {
  const { view } = Route.useParams();
  return <WorkspaceView view={view} />;
}
