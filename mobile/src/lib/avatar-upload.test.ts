import * as ImagePicker from "expo-image-picker";

import { buildAvatarUploadInput } from "@/lib/avatar-upload";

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
      if (uri.includes("large")) {
        this.size = 1500 * 1024;
        return;
      }
      if (uri.includes("compressed")) {
        this.size = 900 * 1024;
        return;
      }
      this.size = 500 * 1024;
    }
  },
}));

describe("buildAvatarUploadInput", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it("keeps a local jpeg that is already within limits", async () => {
    const input = await buildAvatarUploadInput({
      uri: "file:///tmp/avatar.jpg",
      fileName: "avatar.jpg",
      fileSize: 400 * 1024,
      mimeType: undefined,
      width: 512,
      height: 512,
      type: "image",
    } as ImagePicker.ImagePickerAsset);

    expect(input).toEqual({
      file_name: "avatar.jpg",
      content_type: "image/jpeg",
      size_bytes: 400 * 1024,
      file_uri: "file:///tmp/avatar.jpg",
    });
  });

  it("converts a local non-jpeg asset when mimeType is unavailable", async () => {
    const { manipulateAsync } = jest.requireMock("expo-image-manipulator") as {
      manipulateAsync: jest.Mock;
    };
    manipulateAsync.mockResolvedValueOnce({
      uri: "file:///tmp/avatar-compressed.jpg",
    });

    const input = await buildAvatarUploadInput({
      uri: "file:///tmp/avatar.png",
      fileName: "avatar.png",
      fileSize: 400 * 1024,
      mimeType: undefined,
      width: 512,
      height: 512,
      type: "image",
    } as ImagePicker.ImagePickerAsset);

    expect(manipulateAsync).toHaveBeenCalledWith("file:///tmp/avatar.png", [], {
      compress: 0.8,
      format: "jpeg",
    });
    expect(input).toEqual({
      file_name: "avatar.jpg",
      content_type: "image/jpeg",
      size_bytes: 900 * 1024,
      file_uri: "file:///tmp/avatar-compressed.jpg",
    });
  });

  it("normalizes a non-jpeg asset into a compressed jpeg upload", async () => {
    const { manipulateAsync } = jest.requireMock("expo-image-manipulator") as {
      manipulateAsync: jest.Mock;
    };
    manipulateAsync.mockResolvedValueOnce({
      uri: "file:///tmp/avatar-compressed.jpg",
    });

    const input = await buildAvatarUploadInput({
      uri: "content://library/large-avatar.heic",
      fileName: "avatar.heic",
      fileSize: 1500 * 1024,
      mimeType: "image/heic",
      width: 2048,
      height: 2048,
      type: "image",
    } as ImagePicker.ImagePickerAsset);

    expect(manipulateAsync).toHaveBeenCalledWith(
      "content://library/large-avatar.heic",
      [],
      {
        compress: 0.8,
        format: "jpeg",
      },
    );
    expect(input).toEqual({
      file_name: "avatar.jpg",
      content_type: "image/jpeg",
      size_bytes: 900 * 1024,
      file_uri: "file:///tmp/avatar-compressed.jpg",
    });
  });
});
