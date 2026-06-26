import React from "react";
import { act, screen, waitFor } from "@testing-library/react-native";

import { type KompleteFlowApiClient } from "@/api/client";

import ReportsScreen from "@/app/(tabs)/reports";
import { createMockKompleteFlowApiClient } from "@/test-utils/mock-client";
import { buildProjectReport, createDemoSeed } from "@/test-utils/demo-data";
import { renderWithProviders } from "@/test-utils/render";

jest.mock("expo-router", () => {
  return {
    useFocusEffect: jest.fn(),
  };
});

describe("ReportsScreen", () => {
  it("shows the redesigned portfolio summary hierarchy", () => {
    renderWithProviders(<ReportsScreen />);

    expect(
      screen.queryByText(
        "Keep the whole workspace in view with progress, risk, and workload in one place.",
      ),
    ).toBeNull();
    expect(screen.getByText("Portfolio overview")).toBeOnTheScreen();
    expect(screen.getByText("Projects in focus")).toBeOnTheScreen();
    expect(screen.queryByTestId("reports-scope-pills")).toBeNull();
    expect(screen.queryByText("Portfolio Health")).toBeNull();
    expect(screen.queryByText("Portfolio Scope")).toBeNull();
  });

  it("scopes user reports to accessible projects", () => {
    renderWithProviders(<ReportsScreen />, { seed: createMemberSeed() });

    expect(screen.getByText("Project overview")).toBeOnTheScreen();
    expect(screen.getByText("Mobile Launch")).toBeOnTheScreen();
    expect(screen.queryByText("Ops Readiness")).toBeNull();
  });

  it("pull-to-refresh updates report scope when project access changes", async () => {
    const seed = createMemberSeed();
    const companyId = seed.companies[0]?.company.id ?? "";
    const allProjects = seed.projectsByCompany[companyId] ?? [];
    if (allProjects.length < 2) {
      throw new Error("Expected demo seed projects.");
    }

    let currentProjects = [allProjects[0]];
    const baseClient = createMockKompleteFlowApiClient(seed);
    const client: KompleteFlowApiClient = {
      ...baseClient,
      listProjects: jest.fn(async () => structuredClone(currentProjects)),
      getReport: jest.fn(async () => ({
        company_id: companyId,
        generated_at: new Date().toISOString(),
        project_reports: currentProjects
          .map((project) => seed.projectSnapshots[project.id])
          .filter(Boolean)
          .map((project) => buildProjectReport(project!)),
      })),
    };

    renderWithProviders(<ReportsScreen />, { seed, client });

    expect(screen.getByText("Mobile Launch")).toBeOnTheScreen();
    expect(screen.queryByText("Ops Readiness")).toBeNull();

    currentProjects = allProjects;

    act(() => {
      screen
        .getByTestId("reports-scroll-view")
        .props.refreshControl.props.onRefresh();
    });

    await waitFor(() => {
      expect(screen.getByText("Ops Readiness")).toBeOnTheScreen();
    });
  });
});

function createMemberSeed() {
  const seed = createDemoSeed();
  const companyId = seed.companies[0]?.company.id ?? "";
  const member =
    seed.companyMembersByCompany[companyId]?.find(
      (candidate) => candidate.role === "user",
    ) ?? null;

  if (!member) {
    throw new Error("Expected demo seed member.");
  }

  seed.currentUser = {
    id: member.user_id,
    username: member.username ?? member.user_id,
    display_name: member.display_name,
    email: member.email ?? `${member.user_id}@example.com`,
    avatar_url: member.avatar_url,
  };
  seed.companies = seed.companies.map((entry) => ({
    ...entry,
    role: "user" as const,
  }));

  return seed;
}
