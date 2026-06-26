import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";

import { webContentFrameStyle } from "@/components/ui/content-frame";
import { HeaderIconButton } from "@/components/ui/header-controls";
import { Typography } from "@/components/ui/typography";
import { AccountInformationScreen } from "@/features/settings/account-information-screen";
import { useTheme } from "@/hooks/use-theme";
import { useI18n } from "@/i18n/i18n-provider";

export default function CompanyAccountRoute() {
  const router = useRouter();
  const { t } = useI18n();
  const theme = useTheme();

  const goBackToSettings = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }

    router.replace("/(tabs)/settings");
  };

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: false,
          title: t("settings.accountInformation"),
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
            onPress={goBackToSettings}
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
            {t("settings.accountInformation")}
          </Typography>
          <View className="h-12 w-12" />
        </View>
        <AccountInformationScreen />
      </SafeAreaView>
    </>
  );
}
