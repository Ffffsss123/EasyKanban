import React from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, useRouter } from "expo-router";
import { X } from "lucide-react-native";

import { RequireCompanyAdmin } from "@/components/auth/require-company-admin";
import { webContentFrameStyle } from "@/components/ui/content-frame";
import { HeaderIconButton } from "@/components/ui/header-controls";
import { Typography } from "@/components/ui/typography";
import { CompanyMemberForm } from "@/features/company/company-member-form";
import { useTheme } from "@/hooks/use-theme";
import { useI18n } from "@/i18n/i18n-provider";
import { useKompleteFlow } from "@/state/kompleteflow-provider";

export default function AddCompanyMemberSheet() {
  const router = useRouter();
  const { t } = useI18n();
  const theme = useTheme();
  const { activeCompanyId, companies } = useKompleteFlow();

  const activeCompany =
    companies.find((candidate) => candidate.company.id === activeCompanyId)
      ?.company ?? companies[0]?.company;

  return (
    <RequireCompanyAdmin>
      <Stack.Screen
        options={{
          contentStyle: { backgroundColor: theme.card },
          headerShown: false,
          title: t("company.inviteTeammate"),
        }}
      />
      <SafeAreaView
        edges={["top", "bottom"]}
        style={{ backgroundColor: theme.card, flex: 1 }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          className="flex-1"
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
              {t("company.inviteTeammate")}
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

          <View className="flex-1 px-4 pt-4" style={webContentFrameStyle}>
            <Typography variant="body" className="text-muted-foreground">
              {t("company.inviteTeammateCopy", {
                workspace: activeCompany?.name ?? t("common.workspaceFallback"),
              })}
            </Typography>

            <ScrollView
              automaticallyAdjustKeyboardInsets
              className="flex-1"
              contentContainerStyle={{ paddingBottom: 40, paddingTop: 24 }}
              keyboardDismissMode="on-drag"
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <CompanyMemberForm onSuccess={() => router.back()} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </RequireCompanyAdmin>
  );
}
