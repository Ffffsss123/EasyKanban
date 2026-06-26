import { ActivityIndicator, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Typography } from "@/components/ui/typography";
import { useTheme } from "@/hooks/use-theme";
import { useKompleteFlow } from "@/state/kompleteflow-provider";

export function WorkspaceHydrationState() {
  const theme = useTheme();
  const { isWorkspaceHydrating, recoverSession, workspaceError } =
    useKompleteFlow();

  if (!isWorkspaceHydrating && !workspaceError) {
    return null;
  }

  if (isWorkspaceHydrating) {
    return (
      <View className="flex-1 items-center justify-center px-4 py-6">
        <ActivityIndicator color={theme.primary} />
        <Typography variant="h3" className="mt-4 text-center">
          Loading workspace
        </Typography>
      </View>
    );
  }

  return (
    <View className="flex-1 justify-center px-4 py-6">
      <Card className="items-center p-6">
        <Typography variant="h3" className="text-center">
          Workspace unavailable
        </Typography>
        <Typography
          variant="body"
          className="mt-3 text-center text-muted-foreground"
        >
          {workspaceError}
        </Typography>
        <Button
          className="mt-5"
          label="Try again"
          onPress={() => {
            void recoverSession().catch(() => undefined);
          }}
          variant="primary"
        />
      </Card>
    </View>
  );
}
