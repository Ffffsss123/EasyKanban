import React, { useState } from "react";
import { Pressable, ScrollView, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Typography } from "@/components/ui/typography";
import { Card } from "@/components/ui/card";
import { withWebContentFrame } from "@/components/ui/content-frame";
import { UserAvatar } from "@/components/ui/user-avatar";
import { WorkspaceHydrationState } from "@/components/workspace-hydration-state";
import {
  ShieldCheck,
  History,
  LogOut,
  ChevronRight,
  Bell,
  Briefcase,
  Link2,
} from "lucide-react-native";
import { useKompleteFlow } from "@/state/kompleteflow-provider";
import { useIsFocused } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { cn } from "@/lib/utils";
import { useTheme } from "@/hooks/use-theme";
import { useI18n } from "@/i18n/i18n-provider";
import { languagePreferences, type LanguagePreference } from "@/i18n/language";
import { getUserDisplayName, getUserSecondaryName } from "@/lib/user-identity";

export default function SettingsScreen() {
  const theme = useTheme();
  const router = useRouter();
  const isFocused = useIsFocused();
  const { language, preference, setPreference, t } = useI18n();
  const {
    logout,
    activeCompanyId,
    activeCompanyRole,
    companies,
    currentUser,
    isWorkspaceHydrating,
    workspaceError,
  } = useKompleteFlow();
  const [isSigningOut, setIsSigningOut] = useState(false);

  if (!isFocused) {
    return (
      <SafeAreaView
        collapsable={false}
        edges={["top"]}
        style={{ backgroundColor: theme.background, flex: 1 }}
      />
    );
  }

  if (isWorkspaceHydrating || workspaceError) {
    return (
      <SafeAreaView
        collapsable={false}
        edges={["top"]}
        style={{ backgroundColor: theme.background, flex: 1 }}
      >
        <WorkspaceHydrationState />
      </SafeAreaView>
    );
  }

  const activeCompany =
    companies.find((c) => c.company.id === activeCompanyId)?.company ??
    companies[0]?.company;
  const canManageWorkspace = activeCompanyRole === "admin";

  const settingsGroups = [
    {
      title: t("settings.general"),
      items: [
        {
          label: t("settings.notifications"),
          icon: <Bell size={20} color={theme.foreground} />,
          onPress: () => router.push("/company/notifications"),
        },
      ],
    },
    {
      title: t("settings.workspace"),
      items: [
        {
          label: t("settings.sharedLinks"),
          icon: <Link2 size={20} color={theme.foreground} />,
          onPress: () => router.push("/company/shared-links"),
        },
      ],
    },
    {
      title: t("settings.management"),
      show: canManageWorkspace,
      items: [
        {
          label: t("settings.teamAccess"),
          icon: <ShieldCheck size={20} color={theme.foreground} />,
          onPress: () => router.push("/company/admin"),
        },
        {
          label: t("settings.auditLog"),
          icon: <History size={20} color={theme.foreground} />,
          onPress: () => router.push("/company/audit"),
        },
        {
          label: t("settings.deliveryRuns"),
          icon: <Briefcase size={20} color={theme.foreground} />,
          onPress: () => router.push("/company/operations"),
        },
      ],
    },
  ];

  async function handleSignOut() {
    if (isSigningOut) {
      return;
    }

    setIsSigningOut(true);
    try {
      await logout();
      router.replace("/login");
    } catch {
      setIsSigningOut(false);
    }
  }

  return (
    <SafeAreaView
      collapsable={false}
      edges={["top"]}
      style={{ backgroundColor: theme.background, flex: 1 }}
    >
      <ScrollView
        testID="settings-scroll-view"
        className="flex-1"
        contentContainerStyle={withWebContentFrame({
          paddingBottom: 112,
          paddingHorizontal: 16,
          paddingTop: 24,
        })}
        showsVerticalScrollIndicator={false}
      >
        <Typography variant="h1" className="mb-8">
          {t("settings.title")}
        </Typography>

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t("settings.accountInformation")}
          activeOpacity={0.85}
          className="mb-8"
          onPress={() => router.push("/company/account")}
        >
          <Card className="flex-row items-center gap-4">
            <UserAvatar user={currentUser} size={64} />
            <View className="flex-1">
              <Typography variant="h3">
                {getUserDisplayName(currentUser)}
              </Typography>
              <Typography variant="caption">
                {[
                  getUserSecondaryName(currentUser),
                  activeCompany?.name || t("common.workspace"),
                ]
                  .filter(Boolean)
                  .join(" • ")}
              </Typography>
            </View>
            <ChevronRight size={20} color={theme.foreground + "40"} />
          </Card>
        </TouchableOpacity>

        {settingsGroups
          .filter((group) => group.show !== false)
          .map((group, idx) => (
            <View key={idx} className="mb-8">
              <Typography variant="label" className="mb-3 px-1">
                {group.title}
              </Typography>
              <Card className="p-0 overflow-hidden">
                {group.items.map((item, i) => (
                  <TouchableOpacity
                    key={i}
                    onPress={item.onPress}
                    className={cn(
                      "h-16 flex-row items-center justify-between px-4",
                      i !== group.items.length - 1 &&
                        "border-b border-border/20",
                    )}
                  >
                    <View className="flex-row items-center gap-4">
                      <View className="h-10 w-10 items-center justify-center rounded-xl bg-muted/30">
                        {item.icon}
                      </View>
                      <Typography variant="body" className="font-semibold">
                        {item.label}
                      </Typography>
                    </View>
                    <ChevronRight size={20} color={theme.foreground + "40"} />
                  </TouchableOpacity>
                ))}
              </Card>
            </View>
          ))}

        <View className="mb-8">
          <Typography variant="label" className="mb-3 px-1">
            {t("language.label")}
          </Typography>
          <Card className="gap-3">
            <View>
              <Typography variant="body" className="font-semibold">
                {t("language.label")}
              </Typography>
              <Typography variant="caption" className="mt-1">
                {t("language.current", {
                  language:
                    language === "zh"
                      ? t("language.zh")
                      : t("language.english"),
                })}
              </Typography>
            </View>
            <View className="flex-row flex-wrap gap-2">
              {languagePreferences.map((option) => (
                <LanguageOptionButton
                  key={option}
                  active={preference === option}
                  label={languagePreferenceText(option, t)}
                  onPress={() => {
                    void setPreference(option);
                  }}
                />
              ))}
            </View>
          </Card>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            isSigningOut ? t("settings.signingOut") : t("settings.signOut")
          }
          accessibilityState={{ disabled: isSigningOut }}
          className={cn(
            "h-16 flex-row items-center justify-center gap-2 rounded-xl bg-destructive active:opacity-70",
            isSigningOut && "opacity-70",
          )}
          disabled={isSigningOut}
          onPress={() => {
            void handleSignOut();
          }}
        >
          <View className="flex-row items-center gap-3">
            <LogOut size={20} color={theme.card} />
            <Typography
              variant="body"
              className="font-bold text-destructive-foreground"
            >
              {isSigningOut ? t("settings.signingOut") : t("settings.signOut")}
            </Typography>
          </View>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function LanguageOptionButton({
  active,
  label,
  onPress,
}: {
  active: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      className={cn(
        "rounded-full border px-4 py-2 active:opacity-70",
        active
          ? "border-primary bg-primary"
          : "border-border bg-muted/20",
      )}
      onPress={onPress}
    >
      <Typography
        variant="caption"
        className={cn(active && "text-primary-foreground")}
      >
        {label}
      </Typography>
    </Pressable>
  );
}

function languagePreferenceText(
  option: LanguagePreference,
  t: ReturnType<typeof useI18n>["t"],
) {
  switch (option) {
    case "zh":
      return t("language.zh");
    case "en":
      return t("language.english");
    default:
      return t("language.system");
  }
}
