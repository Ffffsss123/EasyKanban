import type * as ImagePicker from "expo-image-picker";
import { File } from "expo-file-system";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";

import type { UploadCurrentUserAvatarInput } from "@/api/contracts";

const maxAvatarUploadBytes = 1000 * 1024;
const avatarCompressionSteps = [0.8, 0.65, 0.5, 0.35];

export async function buildAvatarUploadInput(
  asset: ImagePicker.ImagePickerAsset,
): Promise<UploadCurrentUserAvatarInput> {
  const baseFileName = resolveAvatarFileName(asset);
  const initialSize = asset.fileSize ?? new File(asset.uri).size;
  const initialContentType = resolveInitialContentType(asset);
  const canUploadOriginalJPEG =
    asset.uri.startsWith("file://") &&
    initialSize > 0 &&
    initialSize <= maxAvatarUploadBytes &&
    typeof initialContentType === "string" &&
    isJPEGContentType(initialContentType);

  if (canUploadOriginalJPEG) {
    return {
      file_name: baseFileName,
      content_type: initialContentType,
      size_bytes: initialSize,
      file_uri: asset.uri,
    };
  }

  const compressed = await compressAvatarImage(asset.uri);
  return {
    file_name: renameImageFileToJpeg(baseFileName),
    content_type: "image/jpeg",
    size_bytes: compressed.size,
    file_uri: compressed.uri,
  };
}

async function compressAvatarImage(uri: string) {
  let workingUri = uri;
  let workingSize = new File(uri).size;

  for (const compress of avatarCompressionSteps) {
    const result = await manipulateAsync(workingUri, [], {
      compress,
      format: SaveFormat.JPEG,
    });
    workingUri = result.uri;
    workingSize = new File(result.uri).size;
    if (workingSize > 0 && workingSize <= maxAvatarUploadBytes) {
      break;
    }
  }

  return {
    uri: workingUri,
    size: workingSize,
  };
}

function resolveInitialContentType(asset: ImagePicker.ImagePickerAsset) {
  const explicitContentType = asset.mimeType?.trim();
  if (explicitContentType) {
    return explicitContentType;
  }

  return (
    inferContentTypeFromPath(asset.fileName) ??
    inferContentTypeFromPath(asset.uri)
  );
}

function inferContentTypeFromPath(path?: string | null) {
  const trimmed = path?.trim();
  if (!trimmed) {
    return null;
  }

  const withoutQuery = trimmed.split(/[?#]/, 1)[0] ?? trimmed;
  const extension = withoutQuery.split(".").pop()?.toLowerCase();
  switch (extension) {
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "png":
      return "image/png";
    case "webp":
      return "image/webp";
    case "heic":
      return "image/heic";
    case "heif":
      return "image/heif";
    default:
      return null;
  }
}

function isJPEGContentType(contentType: string | undefined) {
  return contentType?.toLowerCase().includes("jpeg") ?? false;
}

function resolveAvatarFileName(asset: ImagePicker.ImagePickerAsset) {
  const trimmed = asset.fileName?.trim();
  if (trimmed) {
    return trimmed;
  }

  const fallbackName = asset.uri.split("/").pop()?.trim();
  if (fallbackName) {
    return fallbackName;
  }

  return `avatar-${Date.now()}.jpg`;
}

function renameImageFileToJpeg(fileName: string) {
  const trimmed = fileName.trim();
  if (!trimmed) {
    return `avatar-${Date.now()}.jpg`;
  }
  return trimmed.replace(/\.[^.]+$/, "") + ".jpg";
}
