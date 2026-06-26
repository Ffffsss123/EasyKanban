import {
  act,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react-native";
import React from "react";
import { AppState, type AppStateStatus } from "react-native";

import { type KompleteFlowApiClient } from "@/api/client";
import { createMockKompleteFlowApiClient } from "@/test-utils/mock-client";
import { CompanyAdminScreen } from "@/features/company/company-admin-screen";
import { createDemoSeed } from "@/test-utils/demo-data";
import { renderWithProviders } from "@/test-utils/render";

let appStateListener: ((state: AppStateStatus) => void) | null = null;
let focusEffect: (() => void | (() => void)) | null = null;

jest.mock("expo-router", () => {
  return {
    useFocusEffect: (effect: () => void | (() => void)) => {
      focusEffect = effect;
    },
  };
});

describe("CompanyAdminScreen", () => {
  beforeEach(() => {
    appStateListener = null;
    focusEffect = null;
    jest.spyOn(AppState, "addEventListener").mockImplementation(
      (_type, listener) => {
        appStateListener = listener;
        return {
          remove: jest.fn(),
        };
      },
    );
  });

  afterEach(async () => {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 75));
    });
    jest.restoreAllMocks();
  });

  it("renders the paginated directory and opens the add teammate flow", async () => {
    const onAddMember = jest.fn();

    renderWithProviders(<CompanyAdminScreen onAddMember={onAddMember} />);

    await waitFor(() => {
      expect(screen.getByText("worker@example.com")).toBeOnTheScreen();
    });

    fireEvent.press(screen.getByText("Invite"));

    expect(onAddMember).toHaveBeenCalledTimes(1);
  });

  it("refreshes and searches the company directory on focus and app foreground", async () => {
    const seed = createDemoSeed();
    const companyId = seed.companies[0]?.company.id ?? "";
    const fullMembers = createDemoSeed().companyMembersByCompany[companyId] ?? [];
    let currentMembers = (
      seed.companyMembersByCompany[companyId] ?? []
    ).filter((member) => member.email !== "analyst@example.com");

    const baseClient = createMockKompleteFlowApiClient(seed);
    const listCompanyMembers = jest.fn(async (_token, _companyId, input) => {
      const filtered = (currentMembers ?? []).filter((member) => {
        if (!input?.query) {
          return true;
        }
        return [
          member.email,
          member.username,
          member.display_name,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(input.query.toLowerCase());
      });
      return {
        members: filtered.slice(0, input?.limit ?? 50),
        total_count: filtered.length,
        limit: input?.limit ?? 50,
        offset: input?.offset ?? 0,
        next_offset: undefined,
      };
    });
    const client: KompleteFlowApiClient = {
      ...baseClient,
      listCompanyMembers,
    };

    renderWithProviders(<CompanyAdminScreen />, { seed, client });

    await waitFor(() => {
      expect(listCompanyMembers.mock.calls.length).toBeGreaterThan(0);
      expect(screen.queryByText("analyst@example.com")).toBeNull();
    });

    fireEvent.changeText(screen.getByLabelText("Search teammates"), "analyst");

    await waitFor(() => {
      expect(listCompanyMembers).toHaveBeenCalledWith(
        "acc_test",
        companyId,
        expect.objectContaining({ query: "analyst" }),
      );
    });

    currentMembers = fullMembers;

    act(() => {
      focusEffect?.();
    });

    await waitFor(() => {
      expect(listCompanyMembers.mock.calls.length).toBeGreaterThanOrEqual(3);
    });

    act(() => {
      appStateListener?.("active");
    });

    await waitFor(() => {
      expect(listCompanyMembers.mock.calls.length).toBeGreaterThanOrEqual(4);
      expect(screen.getByText("analyst@example.com")).toBeOnTheScreen();
    });
  });

  it("creates and verifies a Clerk domain in-app", async () => {
    renderWithProviders(<CompanyAdminScreen />);

    fireEvent.changeText(screen.getByLabelText("Add verified domain"), "example.com");
    fireEvent.press(screen.getByText("Add domain"));

    await waitFor(() => {
      expect(screen.getByText("example.com")).toBeOnTheScreen();
      expect(screen.getByText("Pending")).toBeOnTheScreen();
    });

    fireEvent.changeText(
      screen.getByLabelText("Verification email for example.com"),
      "owner@example.com",
    );
    fireEvent.press(screen.getByText("Send verification code"));
    fireEvent.changeText(
      screen.getByLabelText("Verification code for example.com"),
      "123456",
    );
    fireEvent.press(screen.getByText("Verify domain"));

    await waitFor(() => {
      expect(screen.getByText("Verified")).toBeOnTheScreen();
      expect(screen.getByText("Auto invite")).toBeOnTheScreen();
    });
  });
});
