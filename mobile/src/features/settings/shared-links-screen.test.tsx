import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import React from "react";
import { Linking, Platform } from "react-native";
import * as Clipboard from "expo-clipboard";

import { buildProjectShareURL } from "@/api/client";
import { createMockKompleteFlowApiClient } from "@/test-utils/mock-client";
import { SharedLinksScreen } from "@/features/settings/shared-links-screen";
import { createDemoSeed } from "@/test-utils/demo-data";
import { renderWithProviders } from "@/test-utils/render";

jest.mock("expo-clipboard", () => ({
  setStringAsync: jest.fn(() => Promise.resolve()),
  setUrlAsync: jest.fn(() => Promise.resolve()),
}));

describe("SharedLinksScreen", () => {
  const openURLSpy = jest
    .spyOn(Linking, "openURL")
    .mockResolvedValue(undefined);

  beforeEach(() => {
    openURLSpy.mockClear();
    jest.mocked(Clipboard.setStringAsync).mockClear();
    jest.mocked(Clipboard.setUrlAsync).mockClear();
  });

  it("renders, copies, opens, and deletes my shared links", async () => {
    const seed = createDemoSeed();
    const client = createMockKompleteFlowApiClient(seed);
    const activeCompanyId = seed.companies[0]?.company.id ?? "";
    const project = seed.projectsByCompany[activeCompanyId]?.[0];
    if (!project) {
      throw new Error("Expected demo project.");
    }

    const grant = await client.createProjectShare("acc_test", project.id, {
      includeDescription: true,
      expiry: "7d",
    });

    renderWithProviders(<SharedLinksScreen />, {
      client,
      seed,
    });

    await waitFor(() => {
      expect(screen.getByText(project.name)).toBeOnTheScreen();
    });
    expect(screen.getByText(/Description visible/)).toBeOnTheScreen();

    fireEvent.press(screen.getByLabelText(`Copy link for ${project.name}`));

    await waitFor(() => {
      const expectedUrl = buildProjectShareURL(grant.token);
      if (Platform.OS === "ios") {
        expect(Clipboard.setUrlAsync).toHaveBeenCalledWith(expectedUrl);
        expect(Clipboard.setStringAsync).not.toHaveBeenCalled();
      } else {
        expect(Clipboard.setStringAsync).toHaveBeenCalledWith(expectedUrl);
        expect(Clipboard.setUrlAsync).not.toHaveBeenCalled();
      }
      expect(screen.getByText("Link copied.")).toBeOnTheScreen();
    });

    fireEvent.press(screen.getByLabelText(`Open link for ${project.name}`));

    await waitFor(() => {
      expect(openURLSpy).toHaveBeenCalledWith(buildProjectShareURL(grant.token));
    });

    fireEvent.press(screen.getByLabelText(`Delete link for ${project.name}`));

    await waitFor(() => {
      expect(screen.getByText("No active shared links yet")).toBeOnTheScreen();
      expect(screen.queryByText("Link deleted.")).toBeNull();
    });
  });

  it("renders an empty state when there are no active shared links", async () => {
    renderWithProviders(<SharedLinksScreen />);

    await waitFor(() => {
      expect(screen.getByText("No active shared links yet")).toBeOnTheScreen();
    });
  });
});
