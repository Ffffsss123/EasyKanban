import { Stack } from "expo-router";

import { RequireSession } from "@/components/auth/require-session";
import { useTheme } from "@/hooks/use-theme";

export default function ModalsLayout() {
  const theme = useTheme();

  return (
    <RequireSession>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.card },
        }}
      />
    </RequireSession>
  );
}
