import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import React from "react";
import * as DocumentPicker from "expo-document-picker";

import { createMockKompleteFlowApiClient } from "@/test-utils/mock-client";
import { CompanyMemberForm } from "@/features/company/company-member-form";
import { createDemoSeed } from "@/test-utils/demo-data";
import { KompleteFlowProvider } from "@/state/kompleteflow-provider";

jest.mock("expo-document-picker", () => ({
  getDocumentAsync: jest.fn(),
}));

jest.mock("expo-file-system", () => {
  class MockFile {
    constructor(uri: string) {
      this.uri = uri;
    }

    uri: string;

    async text() {
      return "email\nworker@example.com\nmanager@example.com\ninvalid-email\n";
    }
  }

  return {
    File: MockFile,
  };
});

describe("CompanyMemberForm", () => {
  it("blocks submit when required fields are missing", () => {
    const createCompanyInvitation = jest.fn();
    const createCompanyInvitationsBulk = jest.fn();

    renderWithClient(
      { createCompanyInvitation, createCompanyInvitationsBulk },
      <CompanyMemberForm />,
    );

    fireEvent.press(screen.getByText("Send invitation"));

    expect(screen.getByText("Email is required.")).toBeOnTheScreen();
    expect(createCompanyInvitation).not.toHaveBeenCalled();
  });

  it("normalizes email and triggers success when the invitation is sent", async () => {
    const onSuccess = jest.fn();
    const createCompanyInvitation = jest.fn(async () => undefined);

    renderWithClient(
      {
        createCompanyInvitation,
        createCompanyInvitationsBulk: jest.fn(),
      },
      <CompanyMemberForm onSuccess={onSuccess} />,
    );

    fireEvent.changeText(screen.getByLabelText("Email"), " Worker@Example.COM ");
    fireEvent.press(screen.getByText("Send invitation"));

    await waitFor(() => {
      expect(createCompanyInvitation).toHaveBeenCalledWith(
        "acc_test",
        "co_000001",
        {
          email: "worker@example.com",
          role: "user",
          projectIds: [],
        },
      );
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });
  });

  it("imports CSV emails and sends a bulk invite", async () => {
    const onSuccess = jest.fn();
    const createCompanyInvitationsBulk = jest.fn(async () => ({
      submitted_count: 3,
      unique_count: 3,
      invited_count: 2,
      promoted_count: 0,
      unchanged_count: 0,
      invalid_count: 1,
      failed_count: 0,
      invalid_emails: ["invalid-email"],
      failed: [],
    }));

    jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [
        {
          uri: "file:///tmp/team.csv",
          name: "team.csv",
        },
      ],
    } as Awaited<ReturnType<typeof DocumentPicker.getDocumentAsync>>);

    renderWithClient(
      {
        createCompanyInvitation: jest.fn(),
        createCompanyInvitationsBulk,
      },
      <CompanyMemberForm onSuccess={onSuccess} />,
    );

    fireEvent.press(screen.getByText("CSV import"));
    fireEvent.press(screen.getByText("Import CSV"));

    await waitFor(() => {
      expect(screen.getByText("team.csv")).toBeOnTheScreen();
      expect(screen.getByText("2 valid emails · 1 invalid")).toBeOnTheScreen();
    });

    fireEvent.press(screen.getByText("Send 2 invitations"));

    await waitFor(() => {
      expect(createCompanyInvitationsBulk).toHaveBeenCalledWith(
        "acc_test",
        "co_000001",
        {
          emails: ["worker@example.com", "manager@example.com"],
          role: "user",
          projectIds: [],
        },
      );
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });
  });
});

function renderWithClient(
  overrides: {
    createCompanyInvitation: jest.Mock;
    createCompanyInvitationsBulk: jest.Mock;
  },
  node: React.ReactElement,
) {
  const seed = createDemoSeed();
  const client = createMockKompleteFlowApiClient(seed);
  client.createCompanyInvitation = overrides.createCompanyInvitation;
  client.createCompanyInvitationsBulk = overrides.createCompanyInvitationsBulk;

  return render(
    <KompleteFlowProvider
      client={client}
      auth={{
        isLoaded: true,
        isSignedIn: true,
        activeCompanyId: seed.companies[0]?.company.id ?? null,
        getToken: async () => "acc_test",
        signOut: async () => undefined,
        setActiveCompany: async () => undefined,
      }}
      seed={{
        currentUser: seed.currentUser,
        companies: seed.companies,
        companyMembersByCompany: seed.companyMembersByCompany,
        activeCompanyId: seed.companies[0]?.company.id ?? null,
        projectsByCompany: seed.projectsByCompany,
      }}
    >
      {node}
    </KompleteFlowProvider>,
  );
}
