import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as ClerkExpo from "@clerk/clerk-expo";
import * as ImagePicker from "expo-image-picker";
import React from "react";

import { demoManagerAvatarURL } from "@/demo/demo-data";
import { AccountInformationScreen } from "@/features/settings/account-information-screen";
import { createDemoSeed } from "@/test-utils/demo-data";
import { createMockKompleteFlowApiClient } from "@/test-utils/mock-client";
import { renderWithProviders } from "@/test-utils/render";

type ClerkExpoTestMock = {
  __getUpdatePasswordCalls: () => {
    currentPassword?: string;
    newPassword?: string;
    signOutOfOtherSessions?: boolean;
  }[];
  __resetMockUser: () => void;
  __setMockUserPasswordEnabled: (enabled: boolean) => void;
};

const clerkExpoMock = ClerkExpo as unknown as ClerkExpoTestMock;

jest.mock("expo-image-picker", () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

jest.mock("expo-image-manipulator", () => ({
  manipulateAsync: jest.fn(),
  SaveFormat: {
    JPEG: "jpeg",
  },
}));

jest.mock("expo-file-system", () => ({
  File: class MockFile {
    size: number;

    constructor(uri: string) {
      this.size = uri.includes("compressed") ? 900 * 1024 : 500 * 1024;
    }
  },
}));

describe("AccountInformationScreen", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clerkExpoMock.__resetMockUser();
    jest
      .mocked(ImagePicker.requestMediaLibraryPermissionsAsync)
      .mockResolvedValue({
        granted: true,
        status: "granted",
        canAskAgain: true,
        expires: "never",
      } as Awaited<
        ReturnType<typeof ImagePicker.requestMediaLibraryPermissionsAsync>
      >);
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
      canceled: true,
      assets: null,
    } as Awaited<ReturnType<typeof ImagePicker.launchImageLibraryAsync>>);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("saves display name changes and keeps username read-only", async () => {
    renderWithProviders(<AccountInformationScreen />);

    expect(screen.queryByText("Account Information")).toBeNull();
    expect(
      screen.queryByText(
        "Update the name and avatar shown across your workspace activity.",
      ),
    ).toBeNull();
    expect(screen.getByText("Komplete Manager")).toBeOnTheScreen();
    expect(screen.getByText("Sign-in username")).toBeOnTheScreen();
    expect(screen.getAllByText("manager").length).toBeGreaterThan(0);
    expect(screen.getByText("Email")).toBeOnTheScreen();
    expect(screen.getAllByText("manager@example.com").length).toBeGreaterThan(
      0,
    );

    fireEvent.changeText(
      screen.getByDisplayValue("Komplete Manager"),
      "Jordan Manager",
    );
    fireEvent.press(screen.getByText("Save changes"));

    await waitFor(() => {
      expect(screen.getByText("Jordan Manager")).toBeOnTheScreen();
      expect(screen.getByText("Account updated.")).toBeOnTheScreen();
    });
  });

  it("launches the photo picker with square crop enabled", async () => {
    renderWithProviders(<AccountInformationScreen />);

    fireEvent.press(screen.getByText("Choose new photo"));

    await waitFor(() => {
      expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
    });
  });

  it("previews the cropped photo and saves it", async () => {
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [
        {
          uri: "file:///tmp/avatar-cropped.jpg",
          width: 512,
          height: 512,
          fileName: "avatar-cropped.jpg",
          fileSize: 2048,
          mimeType: "image/jpeg",
          type: "image",
        },
      ],
    } as Awaited<ReturnType<typeof ImagePicker.launchImageLibraryAsync>>);

    renderWithProviders(<AccountInformationScreen />);

    fireEvent.press(screen.getByText("Choose new photo"));

    await waitFor(() => {
      expect(screen.getByLabelText("User avatar").props.source).toEqual({
        uri: "file:///tmp/avatar-cropped.jpg",
      });
    });

    fireEvent.press(screen.getByText("Save changes"));

    await waitFor(() => {
      expect(screen.getByText("Account updated.")).toBeOnTheScreen();
    });
  });

  it("keeps the screen unchanged when photo selection is canceled", async () => {
    renderWithProviders(<AccountInformationScreen />);

    const saveButton = screen.getByLabelText("Save changes");
    expect(saveButton.props.accessibilityState.disabled).toBe(true);

    fireEvent.press(screen.getByText("Choose new photo"));

    await waitFor(() => {
      expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalled();
    });

    expect(screen.getByLabelText("User avatar").props.source).toEqual({
      uri: demoManagerAvatarURL,
    });
    expect(screen.getByLabelText("Save changes").props.accessibilityState.disabled).toBe(
      true,
    );
    expect(screen.queryByText("Account updated.")).toBeNull();
  });

  it("shows an error when photo library permission is denied", async () => {
    jest
      .mocked(ImagePicker.requestMediaLibraryPermissionsAsync)
      .mockResolvedValueOnce({
        granted: false,
        status: "denied",
        canAskAgain: true,
        expires: "never",
      } as Awaited<
        ReturnType<typeof ImagePicker.requestMediaLibraryPermissionsAsync>
      >);

    renderWithProviders(<AccountInformationScreen />);

    fireEvent.press(screen.getByText("Choose new photo"));

    await waitFor(() => {
      expect(
        screen.getByText("Photo library access is required to choose an avatar."),
      ).toBeOnTheScreen();
    });
    expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled();
  });

  it("changes an existing password and signs out other sessions", async () => {
    renderWithProviders(<AccountInformationScreen />);

    fireEvent.changeText(screen.getByLabelText("Current password"), "old-password");
    fireEvent.changeText(screen.getByLabelText("New password"), "new-password");
    fireEvent.changeText(
      screen.getByLabelText("Confirm new password"),
      "new-password",
    );
    fireEvent.press(screen.getByText("Change password"));

    await waitFor(() => {
      expect(screen.getByText("Password updated.")).toBeOnTheScreen();
    });
    expect(clerkExpoMock.__getUpdatePasswordCalls()).toEqual([
      {
        currentPassword: "old-password",
        newPassword: "new-password",
        signOutOfOtherSessions: true,
      },
    ]);
  });

  it("sets a first password for an OAuth-only account", async () => {
    clerkExpoMock.__setMockUserPasswordEnabled(false);
    renderWithProviders(<AccountInformationScreen />);

    expect(screen.queryByLabelText("Current password")).toBeNull();
    fireEvent.changeText(screen.getByLabelText("New password"), "first-password");
    fireEvent.changeText(
      screen.getByLabelText("Confirm new password"),
      "first-password",
    );
    fireEvent.press(screen.getByText("Set password"));

    await waitFor(() => {
      expect(screen.getByText("Password set.")).toBeOnTheScreen();
    });
    expect(clerkExpoMock.__getUpdatePasswordCalls()).toEqual([
      {
        newPassword: "first-password",
        signOutOfOtherSessions: true,
      },
    ]);
  });

  it("blocks password submission when confirmation does not match", async () => {
    renderWithProviders(<AccountInformationScreen />);

    fireEvent.changeText(screen.getByLabelText("Current password"), "old-password");
    fireEvent.changeText(screen.getByLabelText("New password"), "new-password");
    fireEvent.changeText(screen.getByLabelText("Confirm new password"), "different");
    fireEvent.press(screen.getByText("Change password"));

    expect(screen.getByText("New passwords do not match.")).toBeOnTheScreen();
    expect(clerkExpoMock.__getUpdatePasswordCalls()).toEqual([]);
  });

  it("blocks password submission when the new password is too short", async () => {
    renderWithProviders(<AccountInformationScreen />);

    fireEvent.changeText(screen.getByLabelText("Current password"), "old-password");
    fireEvent.changeText(screen.getByLabelText("New password"), "short");
    fireEvent.changeText(screen.getByLabelText("Confirm new password"), "short");
    fireEvent.press(screen.getByText("Change password"));

    expect(
      screen.getByText("New password must be at least 8 characters."),
    ).toBeOnTheScreen();
    expect(clerkExpoMock.__getUpdatePasswordCalls()).toEqual([]);
  });

  it("surfaces Clerk errors when the current password is wrong", async () => {
    renderWithProviders(<AccountInformationScreen />);

    fireEvent.changeText(screen.getByLabelText("Current password"), "wrong-current");
    fireEvent.changeText(screen.getByLabelText("New password"), "new-password");
    fireEvent.changeText(
      screen.getByLabelText("Confirm new password"),
      "new-password",
    );
    fireEvent.press(screen.getByText("Change password"));

    await waitFor(() => {
      expect(screen.getByText("Current password is incorrect.")).toBeOnTheScreen();
    });
  });

  it("does not save the profile when only the password is updated", async () => {
    const seed = createDemoSeed();
    const baseClient = createMockKompleteFlowApiClient(seed);
    const updateCurrentUserProfile = jest.fn(baseClient.updateCurrentUserProfile);

    renderWithProviders(<AccountInformationScreen />, {
      client: {
        ...baseClient,
        updateCurrentUserProfile,
      },
      seed,
    });

    fireEvent.changeText(screen.getByLabelText("Current password"), "old-password");
    fireEvent.changeText(screen.getByLabelText("New password"), "new-password");
    fireEvent.changeText(
      screen.getByLabelText("Confirm new password"),
      "new-password",
    );
    fireEvent.press(screen.getByText("Change password"));

    await waitFor(() => {
      expect(screen.getByText("Password updated.")).toBeOnTheScreen();
    });
    expect(updateCurrentUserProfile).not.toHaveBeenCalled();
  });
});
