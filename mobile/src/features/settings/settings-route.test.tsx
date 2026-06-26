import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import React from "react";

import SettingsScreen from "@/app/(tabs)/settings";
import { renderWithProviders } from "@/test-utils/render";

const mockPush = jest.fn();
const mockReplace = jest.fn();

jest.mock("expo-router", () => {
  return {
    useRouter: () => ({
      push: mockPush,
      replace: mockReplace,
    }),
  };
});

jest.mock("@react-navigation/native", () => ({
  useIsFocused: () => true,
}));

describe("SettingsScreen route", () => {
  beforeEach(() => {
    mockPush.mockReset();
    mockReplace.mockReset();
  });

  it("replaces the route with login on sign out", async () => {
    renderWithProviders(<SettingsScreen />);

    await act(async () => {
      fireEvent.press(screen.getByText("Sign Out"));
    });

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/login");
    });
  });

  it("waits for logout to finish before replacing the route", async () => {
    let resolveSignOut: (() => void) | null = null;
    const signOutPromise = new Promise<void>((resolve) => {
      resolveSignOut = resolve;
    });

    renderWithProviders(<SettingsScreen />, {
      auth: {
        signOut: () => signOutPromise,
      },
    });

    fireEvent.press(screen.getByText("Sign Out"));

    expect(screen.getByText("Signing Out...")).toBeOnTheScreen();
    expect(mockReplace).not.toHaveBeenCalled();

    await act(async () => {
      resolveSignOut?.();
      await signOutPromise;
    });

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/login");
    });
  });

  it("opens team and access from management", () => {
    renderWithProviders(<SettingsScreen />);

    fireEvent.press(screen.getByText("Team & Access"));

    expect(mockPush).toHaveBeenCalledWith("/company/admin");
  });

  it("opens account information from profile", () => {
    renderWithProviders(<SettingsScreen />);

    fireEvent.press(screen.getByLabelText("Open account information"));

    expect(mockPush).toHaveBeenCalledWith("/company/account");
  });

  it("shows general settings without a duplicate account information row", () => {
    renderWithProviders(<SettingsScreen />);

    expect(screen.getByText("General")).toBeOnTheScreen();
    expect(screen.queryByText("Account Information")).toBeNull();
  });

  it("does not show the company role in the profile summary", () => {
    renderWithProviders(<SettingsScreen />);

    expect(screen.queryByText("admin")).toBeNull();
  });

  it("opens shared links from workspace", () => {
    renderWithProviders(<SettingsScreen />);

    fireEvent.press(screen.getByText("Shared links"));

    expect(mockPush).toHaveBeenCalledWith("/company/shared-links");
  });

  it("renders settings in a padded scroll container", () => {
    renderWithProviders(<SettingsScreen />);

    const scrollView = screen.getByTestId("settings-scroll-view");

    expect(scrollView).toBeOnTheScreen();
    expect(scrollView.props.contentContainerStyle).toEqual(
      expect.objectContaining({
        paddingBottom: 112,
        paddingHorizontal: 16,
        paddingTop: 24,
      }),
    );
  });

  it("defaults to Chinese when the system language is Chinese", () => {
    renderWithProviders(<SettingsScreen />, { systemLocale: "zh-CN" });

    expect(screen.getByText("设置")).toBeOnTheScreen();
    expect(screen.getByText("通知")).toBeOnTheScreen();
  });

  it("keeps English when the user selects English on a Chinese system", () => {
    renderWithProviders(<SettingsScreen />, {
      languagePreference: "en",
      systemLocale: "zh-CN",
    });

    expect(screen.getByText("Settings")).toBeOnTheScreen();
    expect(screen.getByText("Notifications")).toBeOnTheScreen();
  });

  it("updates settings copy when the user switches languages", async () => {
    renderWithProviders(<SettingsScreen />, {
      languagePreference: "en",
      systemLocale: "zh-CN",
    });

    await act(async () => {
      fireEvent.press(screen.getByText("简体中文"));
    });

    expect(screen.getByText("设置")).toBeOnTheScreen();

    await act(async () => {
      fireEvent.press(screen.getByText("系统"));
    });

    expect(screen.getByText("设置")).toBeOnTheScreen();
  });
});
