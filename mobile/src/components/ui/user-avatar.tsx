import React from "react";
import { Image, Text, View } from "react-native";

import { getUserAvatarURL, getUserDisplayName } from "@/lib/user-identity";

type UserAvatarProps = {
  user?: {
    username?: string | null;
    display_name?: string | null;
    avatar_url?: string | null;
  } | null;
  size?: number;
};

export function UserAvatar({ user, size = 56 }: UserAvatarProps) {
  const avatarURL = getUserAvatarURL(user);
  const avatarInitial = getUserAvatarInitial(user);
  const initialSize = Math.max(12, Math.round(size * 0.42));

  return (
    <View
      className="items-center justify-center overflow-hidden rounded-full bg-primary/10"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
      }}
    >
      {avatarURL ? (
        <Image
          source={{ uri: avatarURL }}
          style={{ width: size, height: size }}
          resizeMode="cover"
          accessibilityLabel="User avatar"
        />
      ) : (
        <Text
          accessibilityLabel="Default user avatar"
          className="font-bold text-primary"
          style={{
            fontSize: initialSize,
            includeFontPadding: false,
          }}
        >
          {avatarInitial}
        </Text>
      )}
    </View>
  );
}

function getUserAvatarInitial(
  user: UserAvatarProps["user"],
  fallback = "U",
) {
  const label = getUserDisplayName(user, fallback).trim();
  return Array.from(label || fallback)[0]?.toUpperCase() ?? fallback;
}
