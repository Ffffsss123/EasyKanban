import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import React from "react";
import { Keyboard, Platform, ScrollView, StyleSheet } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";

import { createMockKompleteFlowApiClient } from "@/test-utils/mock-client";
import { demoManagerAvatarURL } from "@/demo/demo-data";
import { ItemDetailScreen } from "@/features/project/item-detail-screen";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { createDemoSeed } from "@/test-utils/demo-data";
import { renderWithProviders } from "@/test-utils/render";

type TestNode = {
  props: {
    testID?: string;
  };
};

jest.mock("expo-document-picker", () => ({
  getDocumentAsync: jest.fn(),
}));

jest.mock("expo-image-picker", () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  requestCameraPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
}));

jest.mock("expo-image-manipulator", () => ({
  manipulateAsync: jest.fn(),
  SaveFormat: {
    JPEG: "jpeg",
  },
}));

jest.mock("expo-file-system", () => ({
  File: class MockFile {
    size: number;

    constructor(uri: string) {
      this.size = uri.includes("compressed") ? 900 * 1024 : 1500 * 1024;
    }
  },
}));

jest.mock("expo-router", () => {
  const React = jest.requireActual<typeof import("react")>("react");

  return {
    Stack: {
      Screen: ({
        options,
      }: {
        options?: {
          headerLeft?: () => React.ReactNode;
          headerRight?: () => React.ReactNode;
        };
      }) => (
        <>
          {options?.headerLeft?.()}
          {options?.headerRight?.()}
        </>
      ),
    },
  };
});

jest.mock("@react-native-picker/picker", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { View } =
    jest.requireActual<typeof import("react-native")>("react-native");

  const Picker = ({
    children,
    onValueChange,
    selectedValue,
    testID,
    ...props
  }: any) => (
    <View
      {...props}
      testID={testID}
      selectedValue={selectedValue}
      valueChange={(value: string, index: number) =>
        onValueChange?.(value, index)
      }
    >
      {children}
    </View>
  );
  function MockPickerItem(_props: any) {
    return null;
  }
  Picker.Item = MockPickerItem;

  return { Picker };
});

jest.mock("@react-native-community/datetimepicker", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { View } =
    jest.requireActual<typeof import("react-native")>("react-native");
  const DateTimePickerAndroid = {
    open: jest.fn(),
    dismiss: jest.fn(),
  };

  function MockDateTimePicker(props: any) {
    return <View {...props} />;
  }

  return {
    __esModule: true,
    default: MockDateTimePicker,
    DateTimePickerAndroid,
  };
});

jest.mock("@/hooks/use-color-scheme", () => ({
  useColorScheme: jest.fn(() => "light"),
}));

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });

  return { promise, resolve, reject };
}

describe("ItemDetailScreen", () => {
  const originalPlatformOS = Platform.OS;

  beforeEach(() => {
    jest.mocked(useColorScheme).mockReturnValue("light");
    jest
      .mocked(ImagePicker.requestMediaLibraryPermissionsAsync)
      .mockResolvedValue({
        granted: true,
        status: "granted",
        canAskAgain: true,
        expires: "never",
      } as Awaited<
        ReturnType<typeof ImagePicker.requestMediaLibraryPermissionsAsync>
      >);
    jest.mocked(ImagePicker.requestCameraPermissionsAsync).mockResolvedValue({
      granted: true,
      status: "granted",
      canAskAgain: true,
      expires: "never",
    } as Awaited<ReturnType<typeof ImagePicker.requestCameraPermissionsAsync>>);
  });

  afterEach(() => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: originalPlatformOS,
    });
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("renders compact view mode by default and cancels task edits cleanly", async () => {
    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
    );

    expect(
      screen.getByTestId("item-detail-scroll").props.stickyHeaderIndices,
    ).toBeUndefined();
    expect(
      screen.getByTestId("item-detail-scroll").props.keyboardShouldPersistTaps,
    ).toBe("handled");
    expect(
      screen.getByTestId("item-detail-scroll").props.keyboardDismissMode,
    ).toBe("on-drag");
    expect(
      screen.getByTestId("item-detail-scroll").props
        .automaticallyAdjustKeyboardInsets,
    ).toBe(true);
    expect(
      screen.getByTestId("item-detail-scroll").props.contentContainerClassName,
    ).not.toContain("pb-");
    expect(
      screen.getByTestId("item-detail-scroll").props.contentContainerStyle,
    ).toEqual(
      expect.objectContaining({
        paddingBottom: 48,
      }),
    );
    expect(
      typeof screen.getByTestId("task-comment-composer").props.onLayout,
    ).toBe("function");
    expect(typeof screen.getByLabelText("Comment body").props.onFocus).toBe(
      "function",
    );
    expect(typeof screen.getByLabelText("Comment body").props.onBlur).toBe(
      "function",
    );
    expect(screen.getAllByText("Ship authentication flow")).toHaveLength(1);
    expect(screen.getByText("Task summary")).toBeOnTheScreen();
    expect(
      screen.getAllByText("Finalize login and company switcher flow.").length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("Comments")).toHaveLength(1);
    expect(screen.getAllByText("Attachments")).toHaveLength(1);
    const sectionIDs = new Set([
      "task-attachments-section",
      "task-comment-composer",
      "task-summary-section",
    ]);
    expect(
      screen
        .getByTestId("item-detail-scroll")
        .findAll((node: TestNode) => sectionIDs.has(node.props.testID ?? ""))
        .map((node: TestNode) => node.props.testID ?? "")
        .filter((testID: string, index: number, orderedTestIDs: string[]) => {
          return orderedTestIDs.indexOf(testID) === index;
        }),
    ).toEqual([
      "task-attachments-section",
      "task-comment-composer",
      "task-summary-section",
    ]);
    expect(screen.queryByLabelText("Item title")).toBeNull();
    expect(screen.queryByLabelText("Stage selector")).toBeNull();

    fireEvent.press(screen.getByLabelText("Edit task"));

    expect(screen.getByText("Edit task")).toBeOnTheScreen();
    expect(screen.getByLabelText("Item title")).toBeOnTheScreen();
    expect(screen.getByLabelText("Stage selector")).toBeOnTheScreen();
    expect(screen.getByLabelText("Assignee selector")).toBeOnTheScreen();
    expect(screen.getByLabelText("Schedule selector")).toBeOnTheScreen();
    expect(
      typeof screen.getByTestId("task-description-editor").props.onLayout,
    ).toBe("function");
    expect(typeof screen.getByLabelText("Task description").props.onFocus).toBe(
      "function",
    );
    expect(typeof screen.getByLabelText("Task description").props.onBlur).toBe(
      "function",
    );
    expect(screen.getAllByLabelText("Cancel task edits")).toHaveLength(1);
    expect(screen.getAllByLabelText("Save task changes")).toHaveLength(1);
    expect(screen.queryByText("Comments")).toBeNull();
    expect(screen.queryByText("Attachments")).toBeNull();
    expect(screen.queryByText("Activity")).toBeNull();

    fireEvent.changeText(
      screen.getByLabelText("Item title"),
      "Temporary edit title",
    );
    fireEvent.press(screen.getByLabelText("Cancel task edits"));

    expect(screen.getByText("Ship authentication flow")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Item title")).toBeNull();
    expect(screen.getByText("Task summary")).toBeOnTheScreen();
    expect(screen.getByText("Comments")).toBeOnTheScreen();
    expect(screen.getByText("Attachments")).toBeOnTheScreen();
  });

  it("adds Android keyboard space while the comment input is focused", async () => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: "android",
    });
    jest.useFakeTimers();

    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
    );

    expect(
      screen.getByTestId("item-detail-scroll").props.contentContainerStyle,
    ).toEqual(
      expect.objectContaining({
        paddingBottom: 48,
      }),
    );

    fireEvent(screen.getByLabelText("Comment body"), "focus");

    await waitFor(() => {
      expect(
        screen.getByTestId("item-detail-scroll").props.contentContainerStyle,
      ).toEqual(
        expect.objectContaining({
          paddingBottom: 468,
        }),
      );
    });

    fireEvent(screen.getByLabelText("Comment body"), "blur");

    await waitFor(() => {
      expect(
        screen.getByTestId("item-detail-scroll").props.contentContainerStyle,
      ).toEqual(
        expect.objectContaining({
          paddingBottom: 48,
        }),
      );
    });
  });

  it("scrolls the description editor back into view when it gains focus", () => {
    jest.useFakeTimers();
    const scrollTo = jest
      .spyOn(ScrollView.prototype, "scrollTo")
      .mockImplementation(() => undefined);

    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
    );

    fireEvent.press(screen.getByLabelText("Edit task"));
    fireEvent(screen.getByTestId("task-description-editor"), "layout", {
      nativeEvent: {
        layout: {
          y: 240,
        },
      },
    });
    fireEvent(screen.getByLabelText("Task description"), "focus");
    jest.runOnlyPendingTimers();

    expect(scrollTo).toHaveBeenCalledWith({
      animated: true,
      y: 216,
    });
  });

  it("adds Android keyboard space for the description editor and top-aligns multiline text", async () => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: "android",
    });
    jest.useFakeTimers();

    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
    );

    fireEvent.press(screen.getByLabelText("Edit task"));

    expect(
      StyleSheet.flatten(screen.getByLabelText("Task description").props.style),
    ).toEqual(
      expect.objectContaining({
        textAlignVertical: "top",
      }),
    );
    expect(
      screen.getByTestId("item-detail-scroll").props.contentContainerStyle,
    ).toEqual(
      expect.objectContaining({
        paddingBottom: 48,
      }),
    );

    fireEvent(screen.getByLabelText("Task description"), "focus");

    await waitFor(() => {
      expect(
        screen.getByTestId("item-detail-scroll").props.contentContainerStyle,
      ).toEqual(
        expect.objectContaining({
          paddingBottom: 468,
        }),
      );
    });

    fireEvent(screen.getByLabelText("Task description"), "blur");

    await waitFor(() => {
      expect(
        screen.getByTestId("item-detail-scroll").props.contentContainerStyle,
      ).toEqual(
        expect.objectContaining({
          paddingBottom: 48,
        }),
      );
    });
  });

  it("saves task fields from edit mode and returns to compact view mode", async () => {
    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
    );

    fireEvent.press(screen.getByLabelText("Edit task"));
    fireEvent.changeText(
      screen.getByLabelText("Item title"),
      "Refined authentication flow",
    );
    fireEvent.changeText(
      screen.getByLabelText("Task description"),
      "## Summary\n\n- Align login states\n- Verify company switcher",
    );

    fireEvent.press(screen.getByLabelText("Stage selector"));
    fireEvent(screen.getByTestId("stage-picker"), "valueChange", "stg_done", 3);

    fireEvent.press(screen.getByLabelText("Assignee selector"));
    fireEvent.press(screen.getByLabelText("Assign to me"));

    fireEvent.press(screen.getByLabelText("Priority selector"));
    fireEvent(
      screen.getByTestId("priority-picker"),
      "valueChange",
      "urgent",
      3,
    );
    fireEvent.changeText(
      screen.getByLabelText("Task labels"),
      "release， auth, release",
    );
    fireEvent.changeText(screen.getByLabelText("Story points"), "13");

    fireEvent.press(screen.getByLabelText("Schedule selector"));
    expect(
      screen.getByText("Pick the dates you want to save for this task."),
    ).toBeOnTheScreen();
    expect(screen.getAllByText("Change").length).toBeGreaterThanOrEqual(2);
    fireEvent.press(screen.getByLabelText("Start date field"));
    fireEvent(
      screen.getByTestId("start-date-picker"),
      "onChange",
      { type: "set" },
      new Date(2026, 3, 10),
    );
    fireEvent.press(screen.getByLabelText("Done picking schedule date"));
    fireEvent.press(screen.getByLabelText("End date field"));
    fireEvent(
      screen.getByTestId("end-date-picker"),
      "onChange",
      { type: "set" },
      new Date(2026, 3, 8),
    );
    fireEvent.press(screen.getByLabelText("Done picking schedule date"));
    fireEvent.press(screen.getByLabelText("Save schedule"));
    expect(
      screen.getByText("End date must be after start date."),
    ).toBeOnTheScreen();

    fireEvent.press(screen.getByLabelText("End date field"));
    fireEvent(
      screen.getByTestId("end-date-picker"),
      "onChange",
      { type: "set" },
      new Date(2026, 3, 12),
    );
    fireEvent.press(screen.getByLabelText("Done picking schedule date"));
    fireEvent.press(screen.getByLabelText("Save schedule"));

    fireEvent.press(screen.getByLabelText("Save task changes"));
    await waitFor(() => {
      expect(screen.getByText("Task summary")).toBeOnTheScreen();
      expect(screen.getByText("Refined authentication flow")).toBeOnTheScreen();
      expect(screen.getAllByText("Summary").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Align login states").length).toBeGreaterThan(
        0,
      );
      expect(
        screen.getAllByText("Verify company switcher").length,
      ).toBeGreaterThan(0);
      expect(screen.getAllByText("Done").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Komplete Manager").length).toBeGreaterThan(0);
      expect(screen.getAllByText("Urgent").length).toBeGreaterThan(0);
      expect(screen.getByText("#release")).toBeOnTheScreen();
      expect(screen.getByText("#auth")).toBeOnTheScreen();
      expect(screen.getByText("13 story points")).toBeOnTheScreen();
      expect(
        screen.getByText("Apr 10, 2026 to Apr 12, 2026"),
      ).toBeOnTheScreen();
      expect(screen.getByText("100%")).toBeOnTheScreen();
      expect(screen.queryByLabelText("Item title")).toBeNull();
      expect(screen.getByText("Comments")).toBeOnTheScreen();
    });
  });

  it("preserves existing multi-word labels when saving another edit", async () => {
    const seed = createDemoSeed();
    const snapshot = seed.projectSnapshots["prj_000001"];

    if (!snapshot) {
      throw new Error("Expected demo project snapshot.");
    }

    seed.projectSnapshots["prj_000001"] = {
      ...snapshot,
      items: snapshot.items.map((item) =>
        item.id === "itm_000001"
          ? {
              ...item,
              labels: ["customer success", "retention"],
            }
          : item,
      ),
    };
    const client = createMockKompleteFlowApiClient(seed);
    const updateSpy = jest.spyOn(client, "updateItem");

    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
      { client, seed },
    );

    fireEvent.press(screen.getByLabelText("Edit task"));
    expect(screen.getByLabelText("Task labels").props.value).toBe(
      "customer success, retention",
    );
    fireEvent.changeText(
      screen.getByLabelText("Item title"),
      "Label preservation check",
    );
    fireEvent.press(screen.getByLabelText("Save task changes"));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalled();
      expect(screen.getByText("#customer success")).toBeOnTheScreen();
      expect(screen.getByText("#retention")).toBeOnTheScreen();
    });
    expect(updateSpy.mock.calls[0]?.[3]).toEqual(
      expect.objectContaining({ title: "Label preservation check" }),
    );
    expect(updateSpy.mock.calls[0]?.[3]).not.toHaveProperty("labels");
  });

  it("rejects invalid story point values before saving", async () => {
    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
    );

    fireEvent.press(screen.getByLabelText("Edit task"));
    fireEvent.changeText(screen.getByLabelText("Story points"), "2.5");
    fireEvent.press(screen.getByLabelText("Save task changes"));

    expect(
      screen.getByText("Story points must be a positive whole number."),
    ).toBeOnTheScreen();

    fireEvent.changeText(screen.getByLabelText("Story points"), "");
    fireEvent.press(screen.getByLabelText("Save task changes"));

    await waitFor(() => {
      expect(screen.getByText("No estimate")).toBeOnTheScreen();
      expect(screen.queryByLabelText("Item title")).toBeNull();
    });
  });

  it("saves blocked state and clears the reason when unblocked", async () => {
    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
    );

    fireEvent.press(screen.getByLabelText("Edit task"));
    fireEvent.press(screen.getByLabelText("Blocked"));
    fireEvent.changeText(
      screen.getByLabelText("Blocked reason"),
      "Waiting for API contract",
    );
    fireEvent.press(screen.getByLabelText("Save task changes"));

    await waitFor(() => {
      expect(screen.getAllByText("Blocked").length).toBeGreaterThan(0);
      expect(
        screen.getAllByText("Waiting for API contract").length,
      ).toBeGreaterThan(0);
      expect(
        screen.queryByText("Blocked: Waiting for API contract"),
      ).toBeNull();
      expect(screen.queryByLabelText("Item title")).toBeNull();
    });

    fireEvent.press(screen.getByLabelText("Edit task"));
    fireEvent.press(screen.getByLabelText("Not blocked"));
    fireEvent.press(screen.getByLabelText("Save task changes"));

    await waitFor(() => {
      expect(screen.getByText("Not blocked")).toBeOnTheScreen();
      expect(screen.queryByText("Waiting for API contract")).toBeNull();
    });
  });

  it("fills blocked reason from an existing active project task", async () => {
    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
    );

    fireEvent.press(screen.getByLabelText("Edit task"));
    fireEvent.press(screen.getByLabelText("Blocked"));
    fireEvent.press(screen.getByLabelText("Select blocking task"));

    expect(screen.getByText("Select blocking task")).toBeOnTheScreen();
    expect(
      screen.queryByLabelText(
        "Select blocking task KFL-1: Ship authentication flow",
      ),
    ).toBeNull();

    fireEvent.changeText(
      screen.getByLabelText("Search blocking tasks"),
      "KFL-2",
    );
    fireEvent.press(
      screen.getByLabelText(
        "Select blocking task KFL-2: Board detail interactions",
      ),
    );

    expect(screen.queryByText("Select blocking task")).toBeNull();
    expect(screen.getByLabelText("Blocked reason").props.value).toBe(
      "Blocked by KFL-2: Board detail interactions",
    );

    fireEvent.changeText(
      screen.getByLabelText("Blocked reason"),
      "Blocked by KFL-2: Board detail interactions until copy is approved",
    );
    fireEvent.press(screen.getByLabelText("Save task changes"));

    await waitFor(() => {
      expect(
        screen.getAllByText(
          "Blocked by KFL-2: Board detail interactions until copy is approved",
        ).length,
      ).toBeGreaterThan(0);
      expect(screen.queryByLabelText("Item title")).toBeNull();
    });

    fireEvent.press(screen.getByLabelText("Edit task"));
    fireEvent.press(screen.getByLabelText("Not blocked"));
    fireEvent.press(screen.getByLabelText("Save task changes"));

    await waitFor(() => {
      expect(screen.getByText("Not blocked")).toBeOnTheScreen();
      expect(
        screen.queryByText(
          "Blocked by KFL-2: Board detail interactions until copy is approved",
        ),
      ).toBeNull();
    });
  });

  it("fills blocked reason with localized task-picker text", async () => {
    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
      { languagePreference: "zh" },
    );

    fireEvent.press(screen.getByLabelText("编辑任务"));
    fireEvent.press(screen.getByLabelText("已阻塞"));
    fireEvent.press(screen.getByLabelText("选择阻塞任务"));
    fireEvent.changeText(screen.getByLabelText("搜索阻塞任务"), "KFL-2");
    fireEvent.press(
      screen.getByLabelText("选择阻塞任务 KFL-2: Board detail interactions"),
    );

    expect(screen.getByLabelText("阻塞原因").props.value).toBe(
      "被 KFL-2 阻塞：Board detail interactions",
    );
  });

  it("can save today as a schedule date without changing the iOS picker value", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-04-12T08:00:00Z"));

    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
    );

    fireEvent.press(screen.getByLabelText("Edit task"));
    fireEvent.press(screen.getByLabelText("Schedule selector"));
    fireEvent.press(screen.getByLabelText("Clear start date"));
    fireEvent.press(screen.getByLabelText("Start date field"));
    fireEvent.press(screen.getByLabelText("Done picking schedule date"));
    fireEvent.press(screen.getByLabelText("Save schedule"));
    fireEvent.press(screen.getByLabelText("Save task changes"));

    await waitFor(() => {
      expect(screen.getByText("Task summary")).toBeOnTheScreen();
      expect(
        screen.getByText("Apr 12, 2026 to Apr 12, 2026"),
      ).toBeOnTheScreen();
    });
  });

  it("passes explicit theme props to the iOS schedule date picker", () => {
    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
    );

    fireEvent.press(screen.getByLabelText("Edit task"));
    fireEvent.press(screen.getByLabelText("Schedule selector"));
    fireEvent.press(screen.getByLabelText("Start date field"));

    const picker = screen.getByTestId("start-date-picker");

    expect(picker.props.textColor).toBe("#0F172A");
    expect(picker.props.themeVariant).toBe("light");
  });

  it("opens the assignee sheet from an unassigned summary row and assigns to me without edit mode", async () => {
    renderWithProviders(
      <ItemDetailScreen itemId="itm_000003" projectId="prj_000001" />,
    );

    expect(screen.getByText("Unassigned")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Item title")).toBeNull();

    fireEvent.press(screen.getByLabelText("Quick assign task"));

    expect(screen.getByText("Assign task")).toBeOnTheScreen();
    fireEvent.press(screen.getByLabelText("Assign to me"));

    await waitFor(() => {
      expect(screen.getByText("Komplete Manager")).toBeOnTheScreen();
      expect(screen.queryByText("Assign task")).toBeNull();
      expect(screen.queryByLabelText("Item title")).toBeNull();
      expect(screen.getByLabelText("Quick assign task")).toBeOnTheScreen();
    });
  });

  it("lifts the quick assignee sheet above the Android keyboard", async () => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: "android",
    });
    const keyboardListeners: Partial<Record<string, (event?: any) => void>> =
      {};
    jest.spyOn(Keyboard, "metrics").mockReturnValue(undefined);
    jest
      .spyOn(Keyboard, "addListener")
      .mockImplementation((event, listener) => {
        keyboardListeners[event] = listener as (event?: any) => void;
        return {
          remove: jest.fn(),
        } as unknown as ReturnType<typeof Keyboard.addListener>;
      });

    renderWithProviders(
      <ItemDetailScreen itemId="itm_000003" projectId="prj_000001" />,
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Quick assign task")).toBeOnTheScreen();
    });
    fireEvent.press(screen.getByLabelText("Quick assign task"));

    await waitFor(() => {
      expect(screen.getByLabelText("Assignee Search")).toBeOnTheScreen();
      expect(
        screen.getByTestId("bottom-sheet-keyboard-avoiding-view"),
      ).toBeOnTheScreen();
    });

    await act(async () => {
      keyboardListeners.keyboardDidShow?.({
        endCoordinates: { height: 360 },
      });
    });

    await waitFor(() => {
      expect(
        screen.getByTestId("bottom-sheet-keyboard-lift").props.style,
      ).toEqual(
        expect.objectContaining({
          paddingBottom: 360,
        }),
      );
    });
  });

  it("quick changes stage from the summary without edit mode", async () => {
    const seed = createDemoSeed();
    const client = createMockKompleteFlowApiClient(seed);
    const moveSpy = jest.spyOn(client, "moveItem");

    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
      { client, seed },
    );

    expect(screen.getByText("In Progress")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Item title")).toBeNull();

    fireEvent.press(screen.getByLabelText("Quick change stage"));

    expect(screen.getByText("Change stage")).toBeOnTheScreen();
    fireEvent.press(screen.getByLabelText("Change stage to Done"));

    await waitFor(() => {
      expect(moveSpy).toHaveBeenCalledWith(
        expect.any(String),
        "prj_000001",
        "itm_000001",
        "stg_done",
        undefined,
      );
      expect(screen.queryByText("Change stage")).toBeNull();
      expect(screen.getByText("Done")).toBeOnTheScreen();
      expect(screen.queryByLabelText("Item title")).toBeNull();
    });
  });

  it("quick changes priority from the summary without edit mode", async () => {
    const seed = createDemoSeed();
    const client = createMockKompleteFlowApiClient(seed);
    const updateSpy = jest.spyOn(client, "updateItem");

    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
      { client, seed },
    );

    expect(screen.getByText("High")).toBeOnTheScreen();

    fireEvent.press(screen.getByLabelText("Quick change priority"));

    expect(screen.getByText("Change priority")).toBeOnTheScreen();
    fireEvent.press(screen.getByLabelText("Change priority to Urgent"));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        expect.any(String),
        "prj_000001",
        "itm_000001",
        { priority: "urgent" },
      );
      expect(screen.queryByText("Change priority")).toBeNull();
      expect(screen.getByText("Urgent")).toBeOnTheScreen();
      expect(screen.queryByLabelText("Item title")).toBeNull();
    });
  });

  it("assigns an unassigned task to another teammate from the summary row", async () => {
    renderWithProviders(
      <ItemDetailScreen itemId="itm_000003" projectId="prj_000001" />,
    );

    fireEvent.press(screen.getByLabelText("Quick assign task"));
    fireEvent.press(screen.getByLabelText("Assign Alex Worker"));

    await waitFor(
      () => {
        expect(screen.getByText("Alex Worker")).toBeOnTheScreen();
        expect(screen.queryByText("Assign task")).toBeNull();
        expect(screen.queryByLabelText("Item title")).toBeNull();
      },
      { timeout: 3000 },
    );
  });

  it("quick assigns a typed non-member display name from the summary row", async () => {
    const seed = createDemoSeed();
    const client = createMockKompleteFlowApiClient(seed);
    const updateSpy = jest.spyOn(client, "updateItem");

    renderWithProviders(
      <ItemDetailScreen itemId="itm_000003" projectId="prj_000001" />,
      { client, seed },
    );

    fireEvent.press(screen.getByLabelText("Quick assign task"));
    expect(screen.getByLabelText("Assign unassigned").props.className).toContain(
      "border-primary",
    );
    fireEvent.changeText(
      screen.getByLabelText("Assignee Search"),
      "Non-existing user",
    );
    expect(
      screen.getByLabelText("Assign unassigned").props.className,
    ).not.toContain("border-primary");
    fireEvent.press(screen.getByLabelText("Close Assign task"));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        expect.any(String),
        "prj_000001",
        "itm_000003",
        {
          assignee_user_id: null,
          assignee_display_name: "Non-existing user",
        },
      );
      expect(screen.queryByText("Assign task")).toBeNull();
      expect(screen.getByText("Non-existing user")).toBeOnTheScreen();
    });
  });

  it("saves a typed non-member display name from edit mode", async () => {
    const seed = createDemoSeed();
    const client = createMockKompleteFlowApiClient(seed);
    const updateSpy = jest.spyOn(client, "updateItem");

    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
      { client, seed },
    );

    fireEvent.press(screen.getByLabelText("Edit task"));
    fireEvent.press(screen.getByLabelText("Assignee selector"));
    fireEvent.changeText(
      screen.getByLabelText("Assignee Search"),
      "Field Contractor",
    );
    fireEvent.press(screen.getByLabelText("Close Assign task"));
    fireEvent.press(screen.getByLabelText("Save task changes"));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        expect.any(String),
        "prj_000001",
        "itm_000001",
        expect.objectContaining({
          assignee_user_id: null,
          assignee_display_name: "Field Contractor",
        }),
      );
      expect(screen.queryByLabelText("Item title")).toBeNull();
      expect(screen.getByText("Field Contractor")).toBeOnTheScreen();
    });
  });

  it("opens the assignee sheet from an assigned summary row and reassigns without edit mode", async () => {
    const seed = createDemoSeed();
    const client = createMockKompleteFlowApiClient(seed);
    const updateSpy = jest.spyOn(client, "updateItem");

    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
      { client, seed },
    );

    expect(screen.getByText("Alex Worker")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Item title")).toBeNull();

    fireEvent.press(screen.getByLabelText("Quick assign task"));

    expect(screen.getByText("Assign task")).toBeOnTheScreen();
    fireEvent.press(screen.getByLabelText("Assign to me"));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        expect.any(String),
        "prj_000001",
        "itm_000001",
        { assignee_user_id: "usr_000001", assignee_display_name: null },
      );
      expect(screen.queryByText("Assign task")).toBeNull();
      expect(screen.getAllByText("Komplete Manager").length).toBeGreaterThan(0);
      expect(screen.queryByLabelText("Item title")).toBeNull();
      expect(screen.getByLabelText("Quick assign task")).toBeOnTheScreen();
    });
  });

  it("confirms before deleting a task and returns to the project", async () => {
    const onBack = jest.fn();

    renderWithProviders(
      <ItemDetailScreen
        itemId="itm_000001"
        onBack={onBack}
        projectId="prj_000001"
      />,
    );

    fireEvent.press(screen.getByLabelText("Delete task"));
    expect(screen.getByText("Delete this task?")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Close Delete this task?")).toBeNull();
    expect(
      screen.getByText(
        "Delete KFL-1 and remove its comments and attachments from this project.",
      ),
    ).toBeOnTheScreen();

    fireEvent.press(screen.getByLabelText("Delete task permanently"));

    await waitFor(() => {
      expect(onBack).toHaveBeenCalledTimes(1);
    });
  });

  it("confirms before archiving a task and returns to the project", async () => {
    const seed = createDemoSeed();
    const client = createMockKompleteFlowApiClient(seed);
    const updateSpy = jest.spyOn(client, "updateItem");
    const onBack = jest.fn();

    renderWithProviders(
      <ItemDetailScreen
        itemId="itm_000001"
        onBack={onBack}
        projectId="prj_000001"
      />,
      { seed, client },
    );

    fireEvent.press(screen.getByLabelText("Archive task"));

    expect(screen.getByText("Archive this task?")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Close Archive this task?")).toBeNull();
    expect(updateSpy).not.toHaveBeenCalled();

    fireEvent.press(screen.getByLabelText("Confirm archiving task"));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        expect.any(String),
        "prj_000001",
        "itm_000001",
        { archived: true },
      );
      expect(onBack).toHaveBeenCalledTimes(1);
    });
  });

  it("duplicates a task and returns to the project", async () => {
    const seed = createDemoSeed();
    const client = createMockKompleteFlowApiClient(seed);
    const duplicateSpy = jest.spyOn(client, "duplicateItem");
    const onBack = jest.fn();

    renderWithProviders(
      <ItemDetailScreen
        itemId="itm_000001"
        onBack={onBack}
        projectId="prj_000001"
      />,
      { seed, client },
    );

    fireEvent.press(screen.getByLabelText("Duplicate task"));

    await waitFor(() => {
      expect(duplicateSpy).toHaveBeenCalledWith(
        expect.any(String),
        "prj_000001",
        "itm_000001",
      );
      expect(onBack).toHaveBeenCalledTimes(1);
    });
  });

  it("restores an archived task from detail", async () => {
    const seed = createDemoSeed();
    const snapshot = seed.projectSnapshots.prj_000001;
    if (!snapshot) {
      throw new Error("missing launch project");
    }
    snapshot.items = snapshot.items.map((item) =>
      item.id === "itm_000001"
        ? { ...item, archived_at: "2026-04-16T00:00:00.000Z" }
        : item,
    );
    const client = createMockKompleteFlowApiClient(seed);
    const updateSpy = jest.spyOn(client, "updateItem");

    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
      { seed, client },
    );

    expect(screen.getByText("Archived")).toBeOnTheScreen();

    fireEvent.press(screen.getByLabelText("Restore task"));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        expect.any(String),
        "prj_000001",
        "itm_000001",
        { archived: false },
      );
      expect(
        screen.queryByText(
          "This task is hidden from active boards, reports, and shared project views until it is restored.",
        ),
      ).toBeNull();
    });
  });

  it("retries restoring an archived task after a transient network failure", async () => {
    const seed = createDemoSeed();
    const snapshot = seed.projectSnapshots.prj_000001;
    if (!snapshot) {
      throw new Error("missing launch project");
    }
    snapshot.items = snapshot.items.map((item) =>
      item.id === "itm_000001"
        ? { ...item, archived_at: "2026-04-16T00:00:00.000Z" }
        : item,
    );
    const client = createMockKompleteFlowApiClient(seed);
    const updateSpy = jest.spyOn(client, "updateItem");
    updateSpy.mockRejectedValueOnce(new Error("Network request failed"));

    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
      { seed, client },
    );

    fireEvent.press(screen.getByLabelText("Restore task"));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledTimes(2);
      expect(
        screen.queryByText(
          "This task is hidden from active boards, reports, and shared project views until it is restored.",
        ),
      ).toBeNull();
      expect(screen.queryByText("Network request failed")).toBeNull();
    });
  });

  it("shows a restore-specific error when restoring an archived task fails", async () => {
    const seed = createDemoSeed();
    const snapshot = seed.projectSnapshots.prj_000001;
    if (!snapshot) {
      throw new Error("missing launch project");
    }
    snapshot.items = snapshot.items.map((item) =>
      item.id === "itm_000001"
        ? { ...item, archived_at: "2026-04-16T00:00:00.000Z" }
        : item,
    );
    const client = createMockKompleteFlowApiClient(seed);
    jest
      .spyOn(client, "updateItem")
      .mockRejectedValue(new Error("Network request failed"));

    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
      { seed, client },
    );

    fireEvent.press(screen.getByLabelText("Restore task"));

    await waitFor(() => {
      expect(screen.getByText("Unable to restore task.")).toBeOnTheScreen();
      expect(screen.queryByText("Network request failed")).toBeNull();
    });
  });

  it("keeps the assignee sheet open and shows an error when quick assign fails", async () => {
    const seed = createDemoSeed();
    const client = createMockKompleteFlowApiClient(seed);
    jest
      .spyOn(client, "updateItem")
      .mockRejectedValueOnce(new Error("Unable to assign task."));

    renderWithProviders(
      <ItemDetailScreen itemId="itm_000003" projectId="prj_000001" />,
      { client, seed },
    );

    fireEvent.press(screen.getByLabelText("Quick assign task"));
    fireEvent.press(screen.getByLabelText("Assign to me"));

    await waitFor(() => {
      expect(screen.getByText("Assign task")).toBeOnTheScreen();
      expect(screen.getByText("Unable to assign task.")).toBeOnTheScreen();
      expect(screen.getAllByText("Unassigned").length).toBeGreaterThan(0);
    });
  });

  it("supports inserting description images and persists them on save", async () => {
    const client = createMockKompleteFlowApiClient(createDemoSeed());
    const originalUploadAttachment = client.uploadAttachment.bind(client);
    const uploadGate = createDeferred<void>();
    const uploadSpy = jest
      .spyOn(client, "uploadAttachment")
      .mockImplementationOnce(async (accessToken, projectId, itemId, input) => {
        await uploadGate.promise;
        return originalUploadAttachment(accessToken, projectId, itemId, input);
      });
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [
        {
          uri: "file:///tmp/launch-board.png",
          width: 1200,
          height: 800,
          type: "image",
          fileName: "launch-board.png",
          fileSize: 2048,
          mimeType: "image/png",
        },
      ],
    } as Awaited<ReturnType<typeof ImagePicker.launchImageLibraryAsync>>);

    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
      { client },
    );

    fireEvent.press(screen.getByLabelText("Edit task"));
    fireEvent.changeText(
      screen.getByLabelText("Task description"),
      "launch board",
    );
    fireEvent(screen.getByLabelText("Task description"), "selectionChange", {
      nativeEvent: { selection: { start: 0, end: 12 } },
    });
    fireEvent.press(screen.getByLabelText("Insert description image"));

    await waitFor(() => {
      expect(screen.getByText("Uploading image...")).toBeOnTheScreen();
      expect(
        screen.getByLabelText("Insert description image").props
          .accessibilityState.disabled,
      ).toBe(true);
    });

    await act(async () => {
      uploadGate.resolve();
    });

    await waitFor(() => {
      const descriptionInput = screen.getByLabelText("Task description");
      expect(descriptionInput.props.value).toBe(
        `![launch board](${demoManagerAvatarURL})`,
      );
      expect(descriptionInput.props.value).not.toContain("file:///");
      expect(
        screen.getByLabelText("Description image launch board"),
      ).toBeOnTheScreen();
    });

    fireEvent.press(screen.getByLabelText("Save task changes"));

    await waitFor(() => {
      expect(screen.getByText("Task summary")).toBeOnTheScreen();
      expect(
        screen.getAllByLabelText("Description image launch board").length,
      ).toBeGreaterThan(0);
      expect(screen.queryByLabelText("Attachment launch-board.png")).toBeNull();
    });
    expect(uploadSpy).toHaveBeenCalledWith(
      "acc_test",
      "prj_000001",
      "itm_000001",
      expect.objectContaining({
        file_name: "launch-board.png",
        source: "description",
      }),
    );
  });

  it("applies description quick buttons to selected text and cursor position", async () => {
    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
    );

    fireEvent.press(screen.getByLabelText("Edit task"));
    fireEvent.changeText(
      screen.getByLabelText("Task description"),
      "Intro\nqwetuii\nOutro",
    );
    fireEvent(screen.getByLabelText("Task description"), "selectionChange", {
      nativeEvent: { selection: { start: 6, end: 13 } },
    });
    fireEvent.press(screen.getByLabelText("Insert description bullets"));

    expect(screen.getByLabelText("Task description").props.value).toBe(
      "Intro\n- qwetuii\nOutro",
    );

    fireEvent(screen.getByLabelText("Task description"), "selectionChange", {
      nativeEvent: { selection: { start: 5, end: 5 } },
    });
    fireEvent.press(screen.getByLabelText("Insert description heading"));

    expect(screen.getByLabelText("Task description").props.value).toBe(
      "Intro\n\n## Section title\n\n- qwetuii\nOutro",
    );

    fireEvent.press(screen.getByLabelText("Insert description bullets"));
    fireEvent.press(screen.getByLabelText("Insert description numbered list"));

    expect(screen.getByLabelText("Task description").props.value).toBe(
      [
        "Intro",
        "",
        "## Section title",
        "",
        "- Key outcome",
        "- Constraint",
        "",
        "1. First step",
        "2. Second step",
        "",
        "- qwetuii",
        "Outro",
      ].join("\n"),
    );
  });

  it("keeps description toolbar actions easy to tap", () => {
    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
    );

    fireEvent.press(screen.getByLabelText("Edit task"));

    [
      "Insert description heading",
      "Insert description bullets",
      "Insert description numbered list",
      "Insert description checklist",
      "Insert description callout",
      "Insert description link",
      "Insert description image",
    ].forEach((label) => {
      const button = screen.getByLabelText(label);

      expect(button.props.accessibilityRole).toBe("button");
      expect(button.props.className).toContain("h-11");
      expect(button.props.className).toContain("w-11");
    });
  });

  it("lets the native description cursor keep advancing after an inserted heading", () => {
    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
    );

    fireEvent.press(screen.getByLabelText("Edit task"));
    fireEvent.changeText(screen.getByLabelText("Task description"), "");
    fireEvent(screen.getByLabelText("Task description"), "selectionChange", {
      nativeEvent: { selection: { start: 0, end: 0 } },
    });
    fireEvent.press(screen.getByLabelText("Insert description heading"));

    const headingInput = screen.getByLabelText("Task description");
    expect(headingInput.props.value).toBe("## Section title");
    expect(headingInput.props.selection).toBeUndefined();

    fireEvent.changeText(headingInput, "## Section title\n");

    const updatedInput = screen.getByLabelText("Task description");
    expect(updatedInput.props.value).toBe("## Section title\n");
    expect(updatedInput.props.selection).toBeUndefined();

    fireEvent.changeText(updatedInput, "## Section title\n\n");
    fireEvent.press(screen.getByLabelText("Insert description bullets"));

    expect(screen.getByLabelText("Task description").props.value).toBe(
      "## Section title\n\n- Key outcome\n- Constraint",
    );
    expect(
      screen.getByLabelText("Task description").props.selection,
    ).toBeUndefined();
  });

  it("supports inserting external links into the description", async () => {
    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
    );

    fireEvent.press(screen.getByLabelText("Edit task"));
    fireEvent.changeText(
      screen.getByLabelText("Task description"),
      "selected copy",
    );
    fireEvent(screen.getByLabelText("Task description"), "selectionChange", {
      nativeEvent: { selection: { start: 0, end: 13 } },
    });
    fireEvent.press(screen.getByLabelText("Insert description link"));

    expect(screen.getByLabelText("Link label").props.value).toBe(
      "selected copy",
    );
    fireEvent.changeText(
      screen.getByLabelText("Link URL"),
      "https://example.com/checklist",
    );
    fireEvent.press(screen.getByLabelText("Insert description link into task"));

    await waitFor(() => {
      const descriptionInput = screen.getByLabelText("Task description");
      expect(descriptionInput.props.value).toBe(
        "[selected copy](https://example.com/checklist)",
      );
      expect(screen.getAllByText("selected copy").length).toBeGreaterThan(0);
      expect(
        screen.getByText("https://example.com/checklist"),
      ).toBeOnTheScreen();
    });
  });

  it("uploads photos, camera captures, and files", async () => {
    const client = createMockKompleteFlowApiClient(createDemoSeed());
    const originalUploadAttachment = client.uploadAttachment.bind(client);
    const uploadGate = createDeferred<void>();
    const uploadSpy = jest
      .spyOn(client, "uploadAttachment")
      .mockImplementationOnce(async (accessToken, projectId, itemId, input) => {
        await uploadGate.promise;
        return originalUploadAttachment(accessToken, projectId, itemId, input);
      });
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [
        {
          uri: "file:///tmp/launch-board.png",
          width: 1200,
          height: 800,
          type: "image",
          fileName: "launch-board.png",
          fileSize: 2048,
          mimeType: "image/png",
        },
        {
          uri: "file:///tmp/flow.png",
          width: 1200,
          height: 800,
          type: "image",
          fileName: "flow.png",
          fileSize: 2048,
          mimeType: "image/png",
        },
      ],
    } as Awaited<ReturnType<typeof ImagePicker.launchImageLibraryAsync>>);
    jest.mocked(ImagePicker.launchCameraAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [
        {
          uri: "file:///tmp/capture.jpg",
          width: 1200,
          height: 800,
          type: "image",
          fileName: "capture.jpg",
          fileSize: 1024,
          mimeType: "image/jpeg",
        },
      ],
    } as Awaited<ReturnType<typeof ImagePicker.launchCameraAsync>>);
    jest.mocked(DocumentPicker.getDocumentAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [
        {
          name: "release-plan.txt",
          mimeType: "text/plain",
          size: 256,
          uri: "file:///tmp/release-plan.txt",
        },
      ],
    } as Awaited<ReturnType<typeof DocumentPicker.getDocumentAsync>>);

    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
      { client },
    );

    fireEvent.press(screen.getByLabelText("Add attachment"));
    fireEvent.press(screen.getByLabelText("Choose photo attachment source"));
    await waitFor(() => {
      expect(screen.getByText("Uploading image...")).toBeOnTheScreen();
      expect(
        screen.getByLabelText("Add attachment").props.accessibilityState
          .disabled,
      ).toBe(true);
    });

    await act(async () => {
      uploadGate.resolve();
    });

    await waitFor(() => {
      expect(screen.getByText("2 photos uploaded.")).toBeOnTheScreen();
      expect(
        screen.getByLabelText("Attachment launch-board.png"),
      ).toBeOnTheScreen();
      expect(screen.getByLabelText("Attachment flow.png")).toBeOnTheScreen();
    });

    fireEvent.press(screen.getByLabelText("Add attachment"));
    fireEvent.press(screen.getByLabelText("Choose camera attachment source"));
    await waitFor(() => {
      expect(screen.getByText("capture.jpg uploaded.")).toBeOnTheScreen();
      expect(screen.getByLabelText("Attachment capture.jpg")).toBeOnTheScreen();
    });

    fireEvent.press(screen.getByLabelText("Add attachment"));
    fireEvent.press(screen.getByLabelText("Choose file attachment source"));
    await waitFor(() => {
      expect(screen.getByText("release-plan.txt uploaded.")).toBeOnTheScreen();
      expect(
        screen.getByLabelText("Attachment release-plan.txt"),
      ).toBeOnTheScreen();
    });
    expect(uploadSpy.mock.calls.map((call) => call[3].source)).toEqual([
      "direct",
      "direct",
      "direct",
      "direct",
    ]);
  });

  it("deletes direct attachments from long press on Android", async () => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: "android",
    });
    const client = createMockKompleteFlowApiClient(createDemoSeed());
    const deleteSpy = jest.spyOn(client, "deleteAttachment");

    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
      { client },
    );

    fireEvent(
      screen.getByLabelText("Attachment auth-checklist.txt"),
      "longPress",
    );
    expect(screen.getByText("Delete attachment?")).toBeOnTheScreen();

    fireEvent.press(screen.getByLabelText("Delete attachment"));

    await waitFor(() => {
      expect(
        screen.queryByLabelText("Attachment auth-checklist.txt"),
      ).toBeNull();
      expect(screen.getByText("auth-checklist.txt deleted.")).toBeOnTheScreen();
    });
    expect(deleteSpy).toHaveBeenCalledWith(
      "acc_test",
      "prj_000001",
      "itm_000001",
      "att_000001",
    );
  });

  it("keeps description-sourced attachments out of the attachments section", () => {
    Object.defineProperty(Platform, "OS", {
      configurable: true,
      value: "android",
    });
    const seed = createDemoSeed();
    seed.projectSnapshots.prj_000001.attachments.push({
      id: "att_description",
      project_id: "prj_000001",
      work_item_id: "itm_000001",
      file_name: "description-image.png",
      content_type: "image/png",
      size_bytes: 1024,
      source: "description",
      uploaded_by: seed.currentUser.id,
      created_at: "2026-04-08T10:10:00.000Z",
      download_url: demoManagerAvatarURL,
    });

    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
      { seed },
    );

    expect(
      screen.queryByLabelText("Attachment description-image.png"),
    ).toBeNull();
    expect(screen.queryByText("Delete attachment?")).toBeNull();
  });

  it("compresses large images before upload", async () => {
    const { manipulateAsync } = jest.requireMock("expo-image-manipulator") as {
      manipulateAsync: jest.Mock;
    };
    manipulateAsync.mockResolvedValueOnce({
      uri: "file:///tmp/launch-board-compressed.jpg",
      width: 1200,
      height: 800,
    });
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [
        {
          uri: "file:///tmp/launch-board.png",
          width: 1200,
          height: 800,
          type: "image",
          fileName: "launch-board.png",
          fileSize: 1500 * 1024,
          mimeType: "image/png",
        },
      ],
    } as Awaited<ReturnType<typeof ImagePicker.launchImageLibraryAsync>>);

    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
    );

    fireEvent.press(screen.getByLabelText("Add attachment"));
    fireEvent.press(screen.getByLabelText("Choose photo attachment source"));

    await waitFor(() => {
      expect(
        screen.getByLabelText("Attachment launch-board.jpg"),
      ).toBeOnTheScreen();
    });
  });

  it("keeps activity collapsed until opened", async () => {
    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
    );

    expect(screen.queryByLabelText("Activity filter all")).toBeNull();

    fireEvent.press(screen.getByText("Activity"));
    expect(screen.getByLabelText("Activity filter all")).toBeOnTheScreen();
  });

  it("orders activity newest first", async () => {
    const seed = createDemoSeed();
    const snapshot = seed.projectSnapshots.prj_000001;
    if (!snapshot) {
      throw new Error("missing launch project");
    }
    snapshot.activity_events = [
      {
        id: "evt_old",
        project_id: "prj_000001",
        work_item_id: "itm_000001",
        actor_id: "usr_000001",
        kind: "item.updated",
        payload: {},
        created_at: "2026-04-08T09:00:00.000Z",
      },
      {
        id: "evt_new",
        project_id: "prj_000001",
        work_item_id: "itm_000001",
        actor_id: "usr_000002",
        kind: "attachment.uploaded",
        payload: { file_name: "brief.pdf" },
        created_at: "2026-04-08T13:00:00.000Z",
      },
      {
        id: "evt_mid",
        project_id: "prj_000001",
        work_item_id: "itm_000001",
        actor_id: "usr_000001",
        kind: "comment.created",
        payload: {},
        created_at: "2026-04-08T10:00:00.000Z",
      },
    ];

    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
      { seed },
    );

    fireEvent.press(screen.getByText("Activity"));

    expect(
      screen
        .getAllByText(/attachment\.uploaded|comment\.created|item\.updated/)
        .map((node) => node.props.children),
    ).toEqual(["attachment.uploaded", "comment.created", "item.updated"]);
  });

  it("shows specific details for a single field activity update", async () => {
    const seed = createDemoSeed();
    const snapshot = seed.projectSnapshots.prj_000001;
    if (!snapshot) {
      throw new Error("missing launch project");
    }
    snapshot.activity_events = [
      {
        id: "evt_priority",
        project_id: "prj_000001",
        work_item_id: "itm_000001",
        actor_id: "usr_000001",
        kind: "item.updated",
        payload: {
          changes: [{ field: "priority", from: "medium", to: "high" }],
        },
        created_at: "2026-04-08T13:00:00.000Z",
      },
    ];

    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
      { seed },
    );

    fireEvent.press(screen.getByText("Activity"));

    expect(
      screen.getByText("Komplete Manager changed Priority"),
    ).toBeOnTheScreen();
    expect(screen.getByText("Priority: Medium -> High")).toBeOnTheScreen();
  });

  it("shows specific details for multiple field activity updates", async () => {
    const seed = createDemoSeed();
    const snapshot = seed.projectSnapshots.prj_000001;
    if (!snapshot) {
      throw new Error("missing launch project");
    }
    snapshot.activity_events = [
      {
        id: "evt_multi",
        project_id: "prj_000001",
        work_item_id: "itm_000001",
        actor_id: "usr_000001",
        kind: "item.updated",
        payload: {
          changes: [
            { field: "stage_id", from: "stg_todo", to: "stg_progress" },
            { field: "assignee_user_id", from: null, to: "usr_000002" },
            { field: "priority", from: "low", to: "urgent" },
            { field: "estimate_points", from: null, to: 8 },
            { field: "labels", from: [], to: ["mobile", "launch"] },
            {
              field: "schedule",
              from: { start_time: null, end_time: null },
              to: {
                start_time: "2026-04-08T09:00:00.000Z",
                end_time: "2026-04-12T17:00:00.000Z",
              },
            },
            { field: "blocked", from: false, to: true },
          ],
        },
        created_at: "2026-04-08T13:00:00.000Z",
      },
    ];

    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
      { seed },
    );

    fireEvent.press(screen.getByText("Activity"));

    expect(
      screen.getByText("Komplete Manager updated 7 fields"),
    ).toBeOnTheScreen();
    expect(screen.getByText("Stage: Todo -> In Progress")).toBeOnTheScreen();
    expect(
      screen.getByText("Assignee: Unassigned -> Alex Worker"),
    ).toBeOnTheScreen();
    expect(screen.getByText("Priority: Low -> Urgent")).toBeOnTheScreen();
    expect(
      screen.getByText("Story points: No estimate -> 8 story points"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("Labels: No labels -> mobile, launch"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("Schedule: No schedule -> Apr 8, 2026 to Apr 12, 2026"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("Blocked status: Not blocked -> Blocked"),
    ).toBeOnTheScreen();
  });

  it("falls back to generic activity update text for old payloads", async () => {
    const seed = createDemoSeed();
    const snapshot = seed.projectSnapshots.prj_000001;
    if (!snapshot) {
      throw new Error("missing launch project");
    }
    snapshot.activity_events = [
      {
        id: "evt_old_payload",
        project_id: "prj_000001",
        work_item_id: "itm_000001",
        actor_id: "usr_000001",
        kind: "item.updated",
        payload: {},
        created_at: "2026-04-08T13:00:00.000Z",
      },
    ];

    renderWithProviders(
      <ItemDetailScreen itemId="itm_000001" projectId="prj_000001" />,
      { seed },
    );

    fireEvent.press(screen.getByText("Activity"));

    expect(
      screen.getByText("Komplete Manager updated the item details"),
    ).toBeOnTheScreen();
  });
});
