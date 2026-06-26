import { render, screen } from "@testing-library/react-native";
import React from "react";
import { View } from "react-native";

import { Button } from "@/components/ui/button";
import {
  HeaderIconButton,
  HeaderPillButton,
} from "@/components/ui/header-controls";
import { Input } from "@/components/ui/input";

describe("touchable icon hit testing", () => {
  it("keeps header icon buttons as the native hit-test target", () => {
    render(
      <HeaderIconButton
        accessibilityLabel="Archive task"
        backgroundColor="#fff"
        borderColor="#ddd"
      >
        <View testID="archive-icon" />
      </HeaderIconButton>,
    );

    expect(screen.getByLabelText("Archive task").props.pointerEvents).toBe(
      "box-only",
    );
  });

  it("keeps header pill buttons as the native hit-test target", () => {
    render(
      <HeaderPillButton
        backgroundColor="#2563eb"
        borderColor="#2563eb"
        icon={<View testID="save-icon" />}
        label="Save"
        textColor="#fff"
      />,
    );

    expect(screen.getByLabelText("Save").props.pointerEvents).toBe("box-only");
  });

  it("keeps shared button icon props out of the native hit-test tree", () => {
    render(
      <Button
        icon={<View testID="add-icon" />}
        label="Add task"
      />,
    );

    const addIcon = screen
      .getByLabelText("Add task")
      .findAllByProps({ testID: "add-icon" })[0];

    expect(addIcon?.props).toMatchObject({
      accessibilityElementsHidden: true,
      accessible: false,
      importantForAccessibility: "no-hide-descendants",
      pointerEvents: "none",
    });
  });

  it("leaves shared button custom children interactive", () => {
    render(
      <Button
        accessibilityLabel="Attachment actions"
        icon={<View testID="attachment-icon" />}
      >
        <View testID="attachment-child" />
      </Button>,
    );

    expect(
      screen.getByLabelText("Attachment actions").props.pointerEvents,
    ).toBeUndefined();
    expect(
      screen
        .getByLabelText("Attachment actions")
        .findAllByProps({ testID: "attachment-icon" })[0]?.props.pointerEvents,
    ).toBe(
      "none",
    );
    expect(
      screen.getByTestId("attachment-child").props.pointerEvents,
    ).toBeUndefined();
  });

  it("keeps input clear buttons as the native hit-test target", () => {
    render(
      <Input
        clearable
        onChangeText={jest.fn()}
        value="Task"
      />,
    );

    expect(screen.getByLabelText("Clear input").props.pointerEvents).toBe(
      "box-only",
    );
  });
});
