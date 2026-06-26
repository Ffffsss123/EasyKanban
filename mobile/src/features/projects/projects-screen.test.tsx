import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import React from "react";

import { type KompleteFlowApiClient } from "@/api/client";

import ProjectsScreen from "@/app/(tabs)/projects";
import { createMockKompleteFlowApiClient } from "@/test-utils/mock-client";
import { buildProjectReport, createDemoSeed } from "@/test-utils/demo-data";
import { renderWithProviders } from "@/test-utils/render";
const mockPush = jest.fn();
let mockSearchParams: { view?: string } = {};

jest.mock("expo-router", () => {
  return {
    useRouter: () => ({
      push: mockPush,
    }),
    useLocalSearchParams: () => mockSearchParams,
    useFocusEffect: jest.fn(),
  };
});

describe("ProjectsScreen", () => {
  beforeEach(() => {
    mockPush.mockReset();
    mockSearchParams = {};
  });

  it("opens explicit sort controls and updates the active sort label", () => {
    renderWithProviders(<ProjectsScreen />);

    expect(screen.getByText("Highest risk")).toBeOnTheScreen();

    fireEvent.press(screen.getByLabelText("Sort projects"));

    expect(screen.getByTestId("projects-sort-modal")).toBeOnTheScreen();
    expect(screen.getByText("Highest completion")).toBeOnTheScreen();
    expect(screen.getByText("Name A-Z")).toBeOnTheScreen();

    fireEvent.press(screen.getByLabelText("Sort projects by Name A-Z"));

    expect(screen.queryByTestId("projects-sort-modal")).toBeNull();
    expect(screen.getByText("Name A-Z")).toBeOnTheScreen();
  });

  it("clears the project search query from the inline clear button", () => {
    renderWithProviders(<ProjectsScreen />);

    fireEvent.changeText(screen.getByLabelText("Search projects..."), "mobile");

    expect(screen.getByLabelText("Clear project search")).toBeOnTheScreen();
    expect(screen.getByText("Mobile Launch")).toBeOnTheScreen();

    fireEvent.press(screen.getByLabelText("Clear project search"));

    expect(screen.queryByLabelText("Clear project search")).toBeNull();
    expect(screen.getByText("Ops Readiness")).toBeOnTheScreen();
  });

  it("only shows accessible projects for member sessions", () => {
    renderWithProviders(<ProjectsScreen />, { seed: createMemberSeed() });

    expect(screen.getByText("Mobile Launch")).toBeOnTheScreen();
    expect(screen.queryByText("Ops Readiness")).toBeNull();
    expect(screen.queryByText("New")).toBeNull();
  });

  it("pull-to-refresh updates the list when project access changes", async () => {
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

    renderWithProviders(<ProjectsScreen />, { seed, client });

    expect(screen.getByText("Mobile Launch")).toBeOnTheScreen();
    expect(screen.queryByText("Ops Readiness")).toBeNull();

    currentProjects = allProjects;

    act(() => {
      screen
        .getByTestId("projects-scroll-view")
        .props.refreshControl.props.onRefresh();
    });

    await waitFor(() => {
      expect(screen.getByText("Ops Readiness")).toBeOnTheScreen();
    });
  });

  it("loads archived projects and opens archived rows in project settings", async () => {
    mockSearchParams = { view: "archived" };
    const seed = createArchivedProjectSeed();

    renderWithProviders(<ProjectsScreen />, {
      seed,
      client: createMockKompleteFlowApiClient(seed),
    });

    await waitFor(() => {
      expect(screen.getByText("Mobile Launch")).toBeOnTheScreen();
      expect(screen.getByText("Archived project")).toBeOnTheScreen();
    });

    fireEvent.press(screen.getByText("Mobile Launch"));

    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/project/[projectId]/settings",
      params: { projectId: "prj_000001" },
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

function createArchivedProjectSeed() {
  const seed = createDemoSeed();
  const project = seed.projectSnapshots.prj_000001?.project;
  if (!project) {
    return seed;
  }

  const archivedProject = {
    ...project,
    archived_at: "2026-05-17T08:00:00.000Z",
  };
  seed.projectSnapshots.prj_000001 = {
    ...seed.projectSnapshots.prj_000001!,
    project: archivedProject,
  };
  seed.projectsByCompany[project.company_id] = (
    seed.projectsByCompany[project.company_id] ?? []
  ).map((candidate) =>
    candidate.id === archivedProject.id ? archivedProject : candidate,
  );

  return seed;
}
