import { createFileRoute } from "@tanstack/react-router";

import { ProjectShareBoardFromResult } from "../../../components/live-project-share";
import { loadProjectShare } from "../../../lib/api";

export const Route = createFileRoute("/shares/project/$token")({
  loader: ({ params }) => loadProjectShare(params.token),
  component: ProjectSharePage,
});

function ProjectSharePage() {
  const { token } = Route.useParams();
  const result = Route.useLoaderData();
  return <ProjectShareBoardFromResult result={result} token={token} />;
}
