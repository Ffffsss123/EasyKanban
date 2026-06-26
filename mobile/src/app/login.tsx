import { Redirect } from "expo-router";

import { LoginScreen } from "@/features/auth/login-screen";
import { useKompleteFlow } from "@/state/kompleteflow-provider";

export default function LoginRoute() {
  const { isAuthenticated, isBootstrapping } = useKompleteFlow();

  if (isBootstrapping) {
    return null;
  }

  if (isAuthenticated) {
    return <Redirect href="/" />;
  }

  return <LoginScreen />;
}
