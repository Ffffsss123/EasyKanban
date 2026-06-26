import { createFileRoute } from "@tanstack/react-router";

import { ProjectShareItemDetailFromResult } from "../../../../../components/live-project-share";
import { loadProjectShare } from "../../../../../lib/api";

export const Route = createFileRoute("/shares/project/$token_/items/$itemId")({
  loader: ({ params }) => loadProjectShare(params.token),
  component: ProjectShareItemDetailPage,
});

function ProjectShareItemDetailPage() {
  const { itemId, token } = Route.useParams();
  const result = Route.useLoaderData();
  return (
    <ProjectShareItemDetailFromResult
      itemId={itemId}
      result={result}
      token={token}
    />
  );
}
