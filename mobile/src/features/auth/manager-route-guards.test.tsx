import React from "react";
import { screen } from "@testing-library/react-native";

import { createDemoSeed } from "@/test-utils/demo-data";
import { renderWithProviders } from "@/test-utils/render";

jest.mock("expo-sharing", () => ({
  isAvailableAsync: jest.fn(),
  shareAsync: jest.fn(),
}));

jest.mock("expo-router", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { Text } =
    jest.requireActual<typeof import("react-native")>("react-native");

  return {
    Redirect: ({ href }: { href: string | { pathname: string } }) => (
      <Text>{`redirect:${typeof href === "string" ? href : href.pathname}`}</Text>
    ),
    Stack: {
      Screen: () => null,
    },
    useLocalSearchParams: () => ({ projectId: "prj_000001" }),
    useRouter: () => ({
      back: jest.fn(),
      push: jest.fn(),
      replace: jest.fn(),
    }),
  };
});

const AddCompanyMemberSheet = jest.requireActual<
  typeof import("@/app/add-company-member")
>("@/app/add-company-member").default;
const CreateProjectModal = jest.requireActual<
  typeof import("@/app/(modals)/create-project")
>("@/app/(modals)/create-project").default;
const CompanyAdminRoute = jest.requireActual<
  typeof import("@/app/company/admin")
>("@/app/company/admin").default;
const CompanyAuditRoute = jest.requireActual<
  typeof import("@/app/company/audit")
>("@/app/company/audit").default;
const CompanyOperationsRoute = jest.requireActual<
  typeof import("@/app/company/operations")
>("@/app/company/operations").default;
const ProjectSettingsRoute = jest.requireActual<
  typeof import("@/app/project/[projectId]/settings")
>("@/app/project/[projectId]/settings").default;

describe("admin route guards", () => {
  it("redirects user access away from admin-only company routes", () => {
    const seed = createMemberSeed();

    renderWithProviders(<CompanyAdminRoute />, { seed });
    expect(screen.getByText("redirect:/(tabs)/home")).toBeOnTheScreen();
  });

  it("redirects member access away from the audit route", () => {
    renderWithProviders(<CompanyAuditRoute />, { seed: createMemberSeed() });

    expect(screen.getByText("redirect:/(tabs)/home")).toBeOnTheScreen();
  });

  it("redirects member access away from the operations route", () => {
    renderWithProviders(<CompanyOperationsRoute />, {
      seed: createMemberSeed(),
    });

    expect(screen.getByText("redirect:/(tabs)/home")).toBeOnTheScreen();
  });

  it("redirects user access away from admin-only modals", () => {
    renderWithProviders(<AddCompanyMemberSheet />, {
      seed: createMemberSeed(),
    });
    expect(screen.getByText("redirect:/(tabs)/home")).toBeOnTheScreen();
  });

  it("redirects members away from the create project modal", () => {
    renderWithProviders(<CreateProjectModal />, { seed: createMemberSeed() });

    expect(screen.getByText("redirect:/(tabs)/home")).toBeOnTheScreen();
  });

  it("redirects non-owner members away from project settings", () => {
    renderWithProviders(<ProjectSettingsRoute />, { seed: createMemberSeed() });

    expect(screen.getByText("redirect:/project/[projectId]")).toBeOnTheScreen();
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
