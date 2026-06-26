import { useClerk } from "@clerk/clerk-expo";
import { Redirect, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { useTheme } from "@/hooks/use-theme";

WebBrowser.maybeCompleteAuthSession();

export default function OAuthNativeCallbackRoute() {
  const { loaded, setActive } = useClerk();
  const theme = useTheme();
  const params = useLocalSearchParams<{
    created_session_id?: string | string[];
  }>();
  const sessionId = firstParam(params.created_session_id);
  const [isActivating, setIsActivating] = useState(Boolean(sessionId));

  useEffect(() => {
    let isMounted = true;

    if (!sessionId) {
      setIsActivating(false);
      return () => {
        isMounted = false;
      };
    }

    if (!loaded) {
      return () => {
        isMounted = false;
      };
    }

    setIsActivating(true);
    void setActive({ session: sessionId })
      .catch(() => undefined)
      .finally(() => {
        if (isMounted) {
          setIsActivating(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [loaded, sessionId, setActive]);

  if (isActivating || !loaded) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator color={theme.primary} size="large" />
      </View>
    );
  }

  return <Redirect href="/" />;
}

function firstParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}
