import type {
  ApiProjectReport,
  ApiStageCount,
  ProjectSnapshotModel,
} from "@/api/contracts";

export const buildStageCounts = (
  project: ProjectSnapshotModel,
): ApiStageCount[] =>
  project.stages.map((stage) => ({
    stage_id: stage.id,
    stage_name: stage.name,
    count: activeProjectItems(project).filter(
      (item) => item.stage_id === stage.id,
    ).length,
  }));

export const buildProjectReport = (
  project: ProjectSnapshotModel,
): ApiProjectReport => {
  const items = activeProjectItems(project);
  return {
    project_id: project.project.id,
    project_name: project.project.name,
    item_count: items.length,
    completion_pct: items.length
      ? Math.round(
          (items.filter((item) => {
            const stage = project.stages.find(
              (candidate) => candidate.id === item.stage_id,
            );
            return stage?.category === "done";
          }).length /
            items.length) *
            100,
        )
      : 0,
    overdue_count: 0,
    stage_counts: buildStageCounts(project),
  };
};

function activeProjectItems(project: ProjectSnapshotModel) {
  return project.items.filter((item) => !item.archived_at);
}
