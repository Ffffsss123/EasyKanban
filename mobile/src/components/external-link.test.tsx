import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import React from "react";
import { Text } from "react-native";

import {
  openBrowserAsync,
  WebBrowserPresentationStyle,
} from "expo-web-browser";

import { ExternalLink } from "@/components/external-link";

jest.mock("expo-router", () => {
  const { Pressable, Text: MockText } =
    jest.requireActual<typeof import("react-native")>("react-native");

  return {
    Link: ({ accessibilityLabel, children, onPress }: any) => (
      <Pressable
        accessibilityLabel={accessibilityLabel ?? "external-link"}
        onPress={() => {
          const event = {
            defaultPrevented: false,
            preventDefault() {
              event.defaultPrevented = true;
            },
          };
          return onPress?.(event);
        }}
      >
        {children ?? <MockText>Open</MockText>}
      </Pressable>
    ),
  };
});

jest.mock("expo-web-browser", () => ({
  WebBrowserPresentationStyle: {
    AUTOMATIC: "automatic",
  },
  openBrowserAsync: jest.fn(async () => undefined),
}));

describe("ExternalLink", () => {
  const originalExpoOS = process.env.EXPO_OS;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.EXPO_OS = "ios";
  });

  afterAll(() => {
    process.env.EXPO_OS = originalExpoOS;
  });

  it("calls the caller onPress before opening the in-app browser", async () => {
    const onPress = jest.fn();

    render(
      <ExternalLink
        accessibilityLabel="Open docs"
        href={"https://example.com" as never}
        onPress={onPress}
      >
        <Text>Open docs</Text>
      </ExternalLink>,
    );

    fireEvent.press(screen.getByText("Open docs"));

    await waitFor(() => {
      expect(onPress).toHaveBeenCalledTimes(1);
      expect(openBrowserAsync).toHaveBeenCalledWith("https://example.com", {
        presentationStyle: WebBrowserPresentationStyle.AUTOMATIC,
      });
    });
  });

  it("respects preventDefault from the caller handler", async () => {
    const onPress = jest.fn((event: { preventDefault: () => void }) => {
      event.preventDefault();
    });

    render(
      <ExternalLink
        accessibilityLabel="Open docs"
        href={"https://example.com" as never}
        onPress={onPress}
      >
        <Text>Open docs</Text>
      </ExternalLink>,
    );

    fireEvent.press(screen.getByText("Open docs"));

    await waitFor(() => {
      expect(onPress).toHaveBeenCalledTimes(1);
    });
    expect(openBrowserAsync).not.toHaveBeenCalled();
  });
});
