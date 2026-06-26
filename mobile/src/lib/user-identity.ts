type UserIdentity = {
  username?: string | null;
  display_name?: string | null;
  email?: string | null;
  avatar_url?: string | null;
};

export function getUserDisplayName(
  user: UserIdentity | null | undefined,
  fallback = "User",
) {
  const displayName = normalize(user?.display_name);
  if (displayName) {
    return displayName;
  }
  const username = normalize(user?.username);
  if (username) {
    return username;
  }
  return fallback;
}

export function getUserSecondaryName(user: UserIdentity | null | undefined) {
  const displayName = normalize(user?.display_name);
  const username = normalize(user?.username);
  if (displayName && username && displayName !== username) {
    return username;
  }
  return undefined;
}

export function getUserInitials(
  user: UserIdentity | null | undefined,
  fallback = "U",
) {
  const label = getUserDisplayName(user, fallback).trim();
  if (!label) {
    return fallback;
  }
  const parts = label.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase();
  }
  return label.slice(0, 1).toUpperCase();
}

export function getUserAvatarURL(user: UserIdentity | null | undefined) {
  return normalize(user?.avatar_url);
}

function normalize(value: string | null | undefined) {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed || undefined;
}
