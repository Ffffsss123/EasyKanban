import React, { useEffect } from "react";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";

import { webContentFrameStyle } from "@/components/ui/content-frame";
import { HeaderIconButton } from "@/components/ui/header-controls";
import { Typography } from "@/components/ui/typography";
import { ProjectSettingsScreen } from "@/features/project/project-settings-screen";
import { useTheme } from "@/hooks/use-theme";
import { useI18n } from "@/i18n/i18n-provider";
import { useKompleteFlow } from "@/state/kompleteflow-provider";

export default function ProjectSettingsRoute() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();
  const router = useRouter();
  const { t } = useI18n();
  const theme = useTheme();
  const { canManageProject, getProject, loadProject } = useKompleteFlow();

  useEffect(() => {
    void loadProject(projectId).catch(() => undefined);
    // loadProject comes from provider context and is intentionally excluded to avoid reload loops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  if (getProject(projectId) && !canManageProject(projectId)) {
    return (
      <Redirect
        href={{ pathname: "/project/[projectId]", params: { projectId } }}
      />
    );
  }

  const goBackToProject = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }

    router.replace({
      pathname: "/project/[projectId]",
      params: { projectId },
    });
  };

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: false,
          title: t("projectSettings.title"),
        }}
      />
      <SafeAreaView
        edges={["top"]}
        style={{ backgroundColor: theme.background, flex: 1 }}
      >
        <View
          className="h-16 flex-row items-center px-5"
          style={webContentFrameStyle}
        >
          <HeaderIconButton
            accessibilityLabel={t("common.back")}
            backgroundColor={theme.card}
            borderColor={theme.border}
            onPress={goBackToProject}
          >
            <ChevronLeft
              color={theme.foreground}
              size={30}
              strokeWidth={2.4}
            />
          </HeaderIconButton>
          <Typography
            variant="h3"
            className="flex-1 text-center"
            numberOfLines={1}
          >
            {t("projectSettings.title")}
          </Typography>
          <View className="h-12 w-12" />
        </View>
        <ProjectSettingsScreen projectId={projectId} />
      </SafeAreaView>
    </>
  );
}
