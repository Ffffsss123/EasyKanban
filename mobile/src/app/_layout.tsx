import "../global.css";

import { ClerkProvider } from "@clerk/clerk-expo";
import { tokenCache } from "@clerk/clerk-expo/token-cache";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import * as SplashScreen from "expo-splash-screen";
import { Stack, useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { StatusBar } from "expo-status-bar";

import { Card } from "@/components/ui/card";
import { Typography } from "@/components/ui/typography";
import { KompleteFlowProvider, useKompleteFlow } from "@/state/kompleteflow-provider";
import { useTheme } from "@/hooks/use-theme";
import { getMobileRuntimeConfig } from "@/config/runtime";
import { I18nProvider, useI18n } from "@/i18n/i18n-provider";
import {
  type HandledNotificationResponseKeyCache,
  notificationResponseKey,
  notificationRouteFromData,
  rememberNotificationResponseKey,
} from "@/notifications/notification-routing";

const runtimeConfig = getMobileRuntimeConfig();
const AUTH_BOOTSTRAP_RECOVERY_DELAY_MS = 5_000;

type AuthRuntimeMode = "pending" | "clerk" | "local-demo";

if (Constants.expoGoConfig == null) {
  SplashScreen.setOptions({
    duration: 250,
    fade: true,
  });
}
void SplashScreen.preventAutoHideAsync();

if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowAlert: true,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export default function RootLayout() {
  const [authRuntimeMode, setAuthRuntimeMode] =
    useState<AuthRuntimeMode>("pending");

  useEffect(() => {
    setAuthRuntimeMode(
      shouldUseLocalDemoOnlyAuth(runtimeConfig.clerkPublishableKey)
        ? "local-demo"
        : "clerk",
    );
  }, []);

  const usesLocalDemoOnlyAuth = authRuntimeMode === "local-demo";
  const app =
    authRuntimeMode === "pending" ? (
      <AuthBootstrapScreen
        canRecover={false}
        isAuthUnavailable={false}
      />
    ) : (
      <KompleteFlowProvider
        auth={
          usesLocalDemoOnlyAuth
            ? {
                isLoaded: true,
                isSignedIn: false,
                activeCompanyId: null,
                getToken: async () => null,
                signOut: async () => undefined,
                setActiveCompany: async () => undefined,
              }
            : undefined
        }
      >
        <RootNavigator isAuthUnavailable={usesLocalDemoOnlyAuth} />
      </KompleteFlowProvider>
    );

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <I18nProvider>
          {authRuntimeMode === "clerk" ? (
            <ClerkProvider
              publishableKey={runtimeConfig.clerkPublishableKey}
              tokenCache={tokenCache}
            >
              {app}
            </ClerkProvider>
          ) : (
            app
          )}
        </I18nProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function RootNavigator({
  isAuthUnavailable,
}: {
  isAuthUnavailable: boolean;
}) {
  const theme = useTheme();
  const router = useRouter();
  const { isAuthenticated, isBootstrapping } = useKompleteFlow();
  const [canRecoverAuthBootstrap, setCanRecoverAuthBootstrap] =
    useState(false);
  const handledNotificationResponseKeysRef =
    useRef<HandledNotificationResponseKeyCache>({
      keys: new Set<string>(),
      order: [],
    });

  useEffect(() => {
    if (!isBootstrapping) {
      setCanRecoverAuthBootstrap(false);
      void SplashScreen.hideAsync();
      return;
    }

    void SplashScreen.hideAsync();
    setCanRecoverAuthBootstrap(false);
    const recoveryTimer = setTimeout(() => {
      setCanRecoverAuthBootstrap(true);
    }, AUTH_BOOTSTRAP_RECOVERY_DELAY_MS);

    return () => {
      clearTimeout(recoveryTimer);
    };
  }, [isBootstrapping]);

  useEffect(() => {
    if (Platform.OS === "web" || !isAuthenticated) {
      return;
    }

    function routeNotificationResponse(
      response: Notifications.NotificationResponse,
    ) {
      const responseKey = notificationResponseKey(response);
      if (
        !rememberNotificationResponseKey(
          handledNotificationResponseKeysRef.current,
          responseKey,
        )
      ) {
        clearLastNotificationResponse();
        return;
      }
      clearLastNotificationResponse();

      const route = notificationRouteFromData(
        response.notification.request.content.data,
      );
      if (route) {
        router.push(route);
        return;
      }
    }

    let mounted = true;
    const subscription = Notifications.addNotificationResponseReceivedListener(
      routeNotificationResponse,
    );
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (mounted && response) {
        routeNotificationResponse(response);
      }
    });
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, [isAuthenticated, router]);

  if (isBootstrapping) {
    return (
      <AuthBootstrapScreen
        canRecover={canRecoverAuthBootstrap}
        isAuthUnavailable={false}
      />
    );
  }

  if (isAuthUnavailable && !isAuthenticated) {
    return (
      <AuthBootstrapScreen
        canRecover
        isAuthUnavailable
      />
    );
  }

  return (
    <>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.background },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="login" options={{ animation: "fade" }} />
        <Stack.Screen
          name="oauth-native-callback"
          options={{ animation: "fade" }}
        />
        <Stack.Protected guard={isAuthenticated}>
          <Stack.Screen
            name="(tabs)"
            options={{ animation: "fade", title: "" }}
          />
          <Stack.Screen
            name="(modals)"
            options={{
              presentation: "fullScreenModal",
              animation: "slide_from_bottom",
              contentStyle: { backgroundColor: theme.card },
            }}
          />
          <Stack.Screen
            name="add-company-member"
            options={{
              presentation: "formSheet",
              animation: "slide_from_bottom",
              contentStyle: { backgroundColor: theme.card },
              sheetAllowedDetents: [0.72, 0.92],
              sheetCornerRadius: 32,
              sheetExpandsWhenScrolledToEdge: true,
              sheetGrabberVisible: false,
              sheetInitialDetentIndex: 1,
            }}
          />
          <Stack.Screen name="company" />
          <Stack.Screen name="project/[projectId]" />
          <Stack.Screen name="project/[projectId]/settings" />
          <Stack.Screen name="project/[projectId]/item/[itemId]" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

function clearLastNotificationResponse() {
  try {
    Notifications.clearLastNotificationResponse();
  } catch {
    // Clearing is best-effort; routing should still work if the native API is unavailable.
  }
}

function AuthBootstrapScreen({
  canRecover,
  isAuthUnavailable,
}: {
  canRecover: boolean;
  isAuthUnavailable: boolean;
}) {
  const theme = useTheme();
  const { t } = useI18n();
  const title = isAuthUnavailable
    ? t("login.authUnavailableTitle")
    : canRecover
      ? t("login.authSlowTitle")
      : t("login.authLoadingTitle");
  const copy = isAuthUnavailable
    ? t("login.authUnavailableCopy")
    : canRecover
      ? t("login.authSlowCopy")
      : t("login.authLoadingCopy");

  return (
    <View className="flex-1 items-center justify-center bg-background px-6 py-10">
      <Card className="w-full max-w-[420px] gap-5 p-6">
        {isAuthUnavailable ? null : <ActivityIndicator color={theme.primary} />}
        <View className="gap-2">
          <Typography variant="label">{t("login.authLoadingLabel")}</Typography>
          <Typography variant="h2">{title}</Typography>
          <Typography variant="body" className="text-muted-foreground">
            {copy}
          </Typography>
        </View>
      </Card>
    </View>
  );
}

function shouldUseLocalDemoOnlyAuth(clerkPublishableKey: string) {
  if (Platform.OS !== "web" || !clerkPublishableKey.startsWith("pk_live_")) {
    return false;
  }
  if (typeof window === "undefined") {
    return false;
  }

  const hostname = window.location.hostname.toLowerCase();
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname === "[::1]" ||
    hostname.endsWith(".localhost")
  );
}
