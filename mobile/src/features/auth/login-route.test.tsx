import React from "react";
import { render } from "@testing-library/react-native";

import LoginRoute from "@/app/login";

const mockRedirect = jest.fn(({ href }: { href: string }) => {
  return `Redirect:${href}`;
});
type LoginScreenMockProps = Record<string, never>;
const mockLoginScreen = jest.fn((_props: LoginScreenMockProps) => "LoginScreen");
const mockUseKompleteFlow = jest.fn();

jest.mock("expo-router", () => ({
  Redirect: (props: { href: string }) => mockRedirect(props),
}));

jest.mock("@/features/auth/login-screen", () => ({
  LoginScreen: (props: LoginScreenMockProps) => mockLoginScreen(props),
}));

jest.mock("@/state/kompleteflow-provider", () => ({
  useKompleteFlow: () => mockUseKompleteFlow(),
}));

describe("LoginRoute", () => {
  beforeEach(() => {
    mockRedirect.mockClear();
    mockLoginScreen.mockClear();
    mockUseKompleteFlow.mockReset();
  });

  it("renders nothing while auth is bootstrapping", () => {
    mockUseKompleteFlow.mockReturnValue({
      isAuthenticated: false,
      isBootstrapping: true,
    });

    render(<LoginRoute />);

    expect(mockLoginScreen).not.toHaveBeenCalled();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("renders the login screen for signed-out sessions", () => {
    mockUseKompleteFlow.mockReturnValue({
      isAuthenticated: false,
      isBootstrapping: false,
    });

    render(<LoginRoute />);

    expect(mockLoginScreen).toHaveBeenCalledTimes(1);
    expect(mockLoginScreen).toHaveBeenCalledWith({});
  });

  it("redirects authenticated sessions before workspace hydration finishes", () => {
    mockUseKompleteFlow.mockReturnValue({
      currentUser: null,
      isAuthenticated: true,
      isBootstrapping: false,
      isWorkspaceHydrating: true,
    });

    render(<LoginRoute />);

    expect(mockLoginScreen).not.toHaveBeenCalled();
    expect(mockRedirect).toHaveBeenCalledWith({ href: "/" });
  });
});
