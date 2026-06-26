import React from "react";
import { AppState, type AppStateStatus } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";

import { ProjectScreen } from "@/features/project/project-screen";
import { useKompleteFlow } from "@/state/kompleteflow-provider";

export default function ProjectRoute() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  const router = useRouter();
  const { refreshProject } = useKompleteFlow();
  const refreshProjectRef = React.useRef(refreshProject);

  React.useEffect(() => {
    refreshProjectRef.current = refreshProject;
  }, [refreshProject]);

  useFocusEffect(
    React.useCallback(() => {
      if (!projectId) {
        return undefined;
      }

      const refreshCurrentProject = () => {
        void refreshProjectRef.current(projectId).catch(() => undefined);
      };

      refreshCurrentProject();

      const subscription = AppState.addEventListener(
        "change",
        (nextState: AppStateStatus) => {
          if (nextState === "active") {
            refreshCurrentProject();
          }
        },
      );

      return () => {
        subscription.remove();
      };
    }, [projectId]),
  );

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }

    router.replace("/(tabs)/projects");
  };

  return (
    <ProjectScreen
      onBack={goBack}
      onOpenItem={(itemId) =>
        router.push({
          pathname: "/project/[projectId]/item/[itemId]",
          params: { projectId, itemId },
        })
      }
      onOpenSettings={() =>
        router.push({
          pathname: "/project/[projectId]/settings",
          params: { projectId },
        })
      }
      projectId={projectId}
    />
  );
}
