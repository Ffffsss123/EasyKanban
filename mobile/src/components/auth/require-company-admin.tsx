import React from "react";
import { Redirect } from "expo-router";

import { useKompleteFlow } from "@/state/kompleteflow-provider";

export function RequireCompanyAdmin({
  children,
}: React.PropsWithChildren) {
  const { activeCompanyRole, isBootstrapping, isWorkspaceHydrating } =
    useKompleteFlow();

  if (isBootstrapping || isWorkspaceHydrating) {
    return null;
  }

  if (activeCompanyRole !== "admin") {
    return <Redirect href="/(tabs)/home" />;
  }

  return <>{children}</>;
}
