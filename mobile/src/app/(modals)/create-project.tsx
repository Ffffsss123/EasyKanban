import React, { useState } from "react";
import { View, ScrollView, KeyboardAvoidingView, Platform } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Typography } from "@/components/ui/typography";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { HeaderIconButton } from "@/components/ui/header-controls";
import {
  webContentFrameStyle,
  withWebContentFrame,
} from "@/components/ui/content-frame";
import { RequireCompanyAdmin } from "@/components/auth/require-company-admin";
import { useKompleteFlow } from "@/state/kompleteflow-provider";
import { Stack, useRouter } from "expo-router";
import { X } from "lucide-react-native";
import { useI18n } from "@/i18n/i18n-provider";
import { useTheme } from "@/hooks/use-theme";

export default function CreateProjectModal() {
  const router = useRouter();
  const { t } = useI18n();
  const theme = useTheme();
  const { createProject } = useKompleteFlow();

  const [projectName, setProjectName] = useState("");
  const [projectKeyPrefix, setProjectKeyPrefix] = useState("");
  const [projectDescription, setProjectDescription] = useState("");
  const [projectError, setProjectError] = useState<string | null>(null);
  const [isCreatingProject, setIsCreatingProject] = useState(false);

  const handleCreate = async () => {
    if (!projectName.trim()) {
      setProjectError(t("createProject.errorNameRequired"));
      return;
    }

    try {
      setIsCreatingProject(true);
      setProjectError(null);
      const project = await createProject({
        name: projectName,
        keyPrefix: projectKeyPrefix || projectName.slice(0, 3).toUpperCase(),
        description: projectDescription,
      });
      router.back();
      router.push(`/project/${project.id}`);
    } catch (error) {
      setProjectError(
        error instanceof Error ? error.message : t("createProject.failed"),
      );
    } finally {
      setIsCreatingProject(false);
    }
  };

  return (
    <RequireCompanyAdmin>
      <SafeAreaProvider style={{ backgroundColor: theme.card, flex: 1 }}>
        <Stack.Screen
          options={{
            contentStyle: { backgroundColor: theme.card },
            headerShown: false,
            title: t("createProject.new"),
          }}
        />
        <SafeAreaView
          edges={["top", "bottom"]}
          style={{ backgroundColor: theme.card, flex: 1 }}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            className="flex-1 bg-card"
          >
            <View
              className="h-16 flex-row items-center px-4"
              style={webContentFrameStyle}
            >
              <View className="h-12 w-12" />
              <Typography
                variant="h3"
                className="flex-1 text-center"
                numberOfLines={1}
              >
                {t("createProject.new")}
              </Typography>
              <HeaderIconButton
                accessibilityLabel={t("common.close")}
                backgroundColor={theme.background}
                borderColor={theme.border}
                onPress={() => router.back()}
              >
                <X color={theme.foreground} size={26} strokeWidth={2.2} />
              </HeaderIconButton>
            </View>

            <View className="flex-1">
              <ScrollView
                automaticallyAdjustKeyboardInsets
                className="flex-1"
                contentContainerStyle={withWebContentFrame({
                  paddingBottom: 24,
                  paddingHorizontal: 16,
                  paddingTop: 32,
                })}
                keyboardDismissMode="on-drag"
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                <View className="gap-6">
                  <Typography variant="body" className="text-foreground/60">
                    {t("createProject.description")}
                  </Typography>

                  <Input
                    label={t("createProject.name")}
                    placeholder={t("createProject.namePlaceholder")}
                    value={projectName}
                    onChangeText={setProjectName}
                    error={
                      projectError && !projectName ? projectError : undefined
                    }
                  />

                  <Input
                    label={t("createProject.keyPrefix")}
                    placeholder={t("createProject.keyPrefixPlaceholder")}
                    autoCapitalize="characters"
                    value={projectKeyPrefix}
                    onChangeText={setProjectKeyPrefix}
                  />

                  <Input
                    label={t("createProject.descriptionLabel")}
                    placeholder={t("createProject.descriptionPlaceholder")}
                    multiline
                    numberOfLines={4}
                    className="h-32 pt-4"
                    value={projectDescription}
                    onChangeText={setProjectDescription}
                  />

                  {projectError && projectName ? (
                    <Typography variant="caption" className="text-destructive">
                      {projectError}
                    </Typography>
                  ) : null}
                </View>
              </ScrollView>

              <View
                className="border-t border-border/20 px-4 pt-4"
                style={withWebContentFrame({ paddingBottom: 24 })}
              >
                <Button
                  label={
                    isCreatingProject
                      ? t("createProject.submitting")
                      : t("createProject.submit")
                  }
                  disabled={isCreatingProject}
                  onPress={handleCreate}
                />
              </View>
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </SafeAreaProvider>
    </RequireCompanyAdmin>
  );
}
