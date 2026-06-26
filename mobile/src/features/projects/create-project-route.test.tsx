import { fireEvent, screen } from "@testing-library/react-native";
import React from "react";

import CreateProjectModal from "@/app/(modals)/create-project";
import { renderWithProviders } from "@/test-utils/render";

const mockBack = jest.fn();
const mockPush = jest.fn();

jest.mock("expo-router", () => {
  const React = jest.requireActual<typeof import("react")>("react");

  return {
    Stack: {
      Screen: ({
        options,
      }: {
        options?: {
          headerRight?: () => React.ReactNode;
        };
      }) => <>{options?.headerRight?.()}</>,
    },
    useRouter: () => ({
      back: mockBack,
      push: mockPush,
    }),
  };
});

describe("CreateProjectModal", () => {
  beforeEach(() => {
    mockBack.mockReset();
    mockPush.mockReset();
  });

  it("closes the modal from the close action", () => {
    renderWithProviders(<CreateProjectModal />);

    fireEvent.press(screen.getByLabelText("Close"));

    expect(mockBack).toHaveBeenCalledTimes(1);
  });
});
