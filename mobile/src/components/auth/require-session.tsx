import React from "react";
import { Redirect } from "expo-router";

import { useKompleteFlow } from "@/state/kompleteflow-provider";

export function RequireSession({
  children,
}: React.PropsWithChildren) {
  const { isAuthenticated, isBootstrapping } = useKompleteFlow();

  if (isBootstrapping) {
    return null;
  }

  if (!isAuthenticated) {
    return <Redirect href="/login" />;
  }

  return <>{children}</>;
}
