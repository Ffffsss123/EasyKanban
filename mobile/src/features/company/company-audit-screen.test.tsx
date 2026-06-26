import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import React from "react";

import { CompanyAuditScreen } from "@/features/company/company-audit-screen";
import { renderWithProviders } from "@/test-utils/render";

describe("CompanyAuditScreen", () => {
  it("loads and filters company audit history", async () => {
    renderWithProviders(<CompanyAuditScreen />);

    await waitFor(() => {
      expect(screen.getByText(
          "Komplete Manager added Alex Worker to the company as user",
        ),).toBeOnTheScreen();
    });

    fireEvent.press(screen.getByLabelText("Audit filter project"));

    expect(screen.getByText("Alex Worker moved a work item to stg_progress"),).toBeOnTheScreen();
    expect(
      screen.queryByText(
        "Komplete Manager added Alex Worker to the company as user",
      ),
    ).toBeNull();

    fireEvent.changeText(screen.getByLabelText("Audit search"), "launch");

    expect(screen.getByText("Komplete Manager created Mobile Launch")).toBeOnTheScreen();
  });
});
