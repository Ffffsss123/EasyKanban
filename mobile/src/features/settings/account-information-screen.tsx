import React, { useEffect, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { isClerkAPIResponseError, useUser } from "@clerk/clerk-expo";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { withWebContentFrame } from "@/components/ui/content-frame";
import { Input } from "@/components/ui/input";
import { Typography } from "@/components/ui/typography";
import { useI18n } from "@/i18n/i18n-provider";
import { UserAvatar } from "@/components/ui/user-avatar";
import { buildAvatarUploadInput } from "@/lib/avatar-upload";
import { getUserDisplayName, getUserSecondaryName } from "@/lib/user-identity";
import { useKompleteFlow } from "@/state/kompleteflow-provider";

type AccountInformationScreenProps = Record<string, never>;

export function AccountInformationScreen(_props: AccountInformationScreenProps) {
  const {
    currentUser,
    removeCurrentUserAvatar,
    updateCurrentUserProfile,
    uploadCurrentUserAvatar,
  } = useKompleteFlow();
  const { isLoaded: isClerkUserLoaded, user } = useUser();
  const { t } = useI18n();

  const [displayNameDraft, setDisplayNameDraft] = useState(
    currentUser?.display_name ?? "",
  );
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [selectedAvatar, setSelectedAvatar] =
    useState<ImagePicker.ImagePickerAsset | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [busy, setBusy] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);

  useEffect(() => {
    setDisplayNameDraft(currentUser?.display_name ?? "");
    setSelectedAvatar(null);
    setRemoveAvatar(false);
  }, [currentUser?.avatar_url, currentUser?.display_name]);

  const avatarPreviewUser = useMemo(
    () => ({
      ...currentUser,
      avatar_url:
        selectedAvatar?.uri ??
        (removeAvatar ? undefined : currentUser?.avatar_url),
      display_name: displayNameDraft,
    }),
    [currentUser, displayNameDraft, removeAvatar, selectedAvatar?.uri],
  );
  const initialDisplayName = currentUser?.display_name?.trim() ?? "";
  const hasChanges =
    selectedAvatar !== null ||
    removeAvatar ||
    displayNameDraft.trim() !== initialDisplayName;
  const hasExistingPassword = Boolean(user?.passwordEnabled);
  const canSubmitPassword =
    Boolean(user) &&
    !passwordBusy &&
    newPassword.length > 0 &&
    confirmNewPassword.length > 0 &&
    (!hasExistingPassword || currentPassword.length > 0);

  useEffect(() => {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmNewPassword("");
    setPasswordError(null);
    setPasswordMessage(null);
  }, [user?.id]);

  async function handleChoosePhoto() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError(t("account.photoPermission"));
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (result.canceled || result.assets.length === 0) {
      return;
    }

    setError(null);
    setMessage(null);
    setRemoveAvatar(false);
    setSelectedAvatar(result.assets[0] ?? null);
  }

  async function handleSave() {
    try {
      setBusy(true);
      setError(null);
      setMessage(null);
      const nextDisplayName = displayNameDraft;

      if (removeAvatar && currentUser?.avatar_url) {
        await removeCurrentUserAvatar();
      }
      if (selectedAvatar) {
        await uploadCurrentUserAvatar(
          await buildAvatarUploadInput(selectedAvatar),
        );
      }
      await updateCurrentUserProfile({ display_name: nextDisplayName });

      setMessage(t("account.updated"));
    } catch (nextError) {
      setError(
        nextError instanceof Error
          ? nextError.message
          : t("account.updateFailed"),
      );
    } finally {
      setBusy(false);
    }
  }

  async function handlePasswordSave() {
    if (!user) {
      setPasswordError(t("account.passwordUpdateFailed"));
      return;
    }
    if (hasExistingPassword && currentPassword.length === 0) {
      setPasswordError(t("account.currentPasswordRequired"));
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError(t("account.passwordTooShort"));
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError(t("account.passwordMismatch"));
      return;
    }

    try {
      setPasswordBusy(true);
      setPasswordError(null);
      setPasswordMessage(null);
      const wasPasswordEnabled = hasExistingPassword;
      await user.updatePassword({
        ...(wasPasswordEnabled ? { currentPassword } : {}),
        newPassword,
        signOutOfOtherSessions: true,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      setPasswordMessage(
        wasPasswordEnabled
          ? t("account.passwordUpdated")
          : t("account.passwordSet"),
      );
    } catch (nextError) {
      setPasswordError(
        readClerkError(nextError, t("account.passwordUpdateFailed")),
      );
    } finally {
      setPasswordBusy(false);
    }
  }

  function updatePasswordDraft(
    update: React.Dispatch<React.SetStateAction<string>>,
    value: string,
  ) {
    update(value);
    setPasswordError(null);
    setPasswordMessage(null);
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
      <ScrollView
        automaticallyAdjustKeyboardInsets
        className="flex-1"
        contentContainerClassName="gap-5 px-5 pb-12 pt-4"
        contentContainerStyle={withWebContentFrame()}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
      >
        <Card className="p-5">
          <View className="flex-row items-center gap-4">
            <UserAvatar user={avatarPreviewUser} size={72} />
            <View className="flex-1">
              <Typography variant="h3">
                {getUserDisplayName(avatarPreviewUser)}
              </Typography>
              {getUserSecondaryName(avatarPreviewUser) ? (
                <Typography variant="caption" className="mt-1">
                  {getUserSecondaryName(avatarPreviewUser)}
                </Typography>
              ) : null}
              {currentUser?.email ? (
                <Typography
                  variant="caption"
                  className="mt-1 text-muted-foreground"
                >
                  {currentUser.email}
                </Typography>
              ) : null}
            </View>
          </View>

          <View className="mt-5 flex-row flex-wrap gap-3">
            <Button
              variant="secondary"
              size="sm"
              label={
                selectedAvatar || currentUser?.avatar_url
                  ? t("account.chooseNewPhoto")
                  : t("account.choosePhoto")
              }
              onPress={() => {
                void handleChoosePhoto();
              }}
            />
            {selectedAvatar || currentUser?.avatar_url ? (
              <Button
                variant="ghost"
                size="sm"
                label={t("account.removePhoto")}
                onPress={() => {
                  setSelectedAvatar(null);
                  setRemoveAvatar(true);
                  setError(null);
                  setMessage(null);
                }}
              />
            ) : null}
          </View>
        </Card>

        <Card className="p-5">
          <Input
            label={t("account.displayName")}
            placeholder={t("account.placeholderName")}
            value={displayNameDraft}
            onChangeText={(value) => {
              setDisplayNameDraft(value);
              setMessage(null);
            }}
            autoCapitalize="words"
          />

          <View className="mt-4 gap-3">
            <ReadonlyField
              label={t("account.signInUsername")}
              value={currentUser?.username ?? t("account.noUsername")}
            />
            <ReadonlyField
              label={t("common.email")}
              value={currentUser?.email ?? t("account.noEmail")}
            />
          </View>

          {error ? (
            <Typography variant="caption" className="mt-4 text-destructive">
              {error}
            </Typography>
          ) : null}
          {message ? (
            <Typography variant="caption" className="mt-4 text-primary">
              {message}
            </Typography>
          ) : null}

          <Button
            className="mt-5"
            disabled={!hasChanges || busy}
            label={busy ? t("common.saving") : t("account.saveChanges")}
            onPress={() => {
              void handleSave();
            }}
          />
        </Card>

        <Card className="gap-4 p-5">
          <Typography variant="h3">{t("account.passwordTitle")}</Typography>
          {hasExistingPassword ? (
            <Input
              label={t("account.currentPassword")}
              value={currentPassword}
              onChangeText={(value) => {
                updatePasswordDraft(setCurrentPassword, value);
              }}
              autoCapitalize="none"
              autoComplete="current-password"
              secureTextEntry
              textContentType="password"
            />
          ) : null}
          <Input
            label={t("account.newPassword")}
            value={newPassword}
            onChangeText={(value) => {
              updatePasswordDraft(setNewPassword, value);
            }}
            autoCapitalize="none"
            autoComplete="new-password"
            secureTextEntry
            textContentType="newPassword"
          />
          <Input
            label={t("account.confirmNewPassword")}
            value={confirmNewPassword}
            onChangeText={(value) => {
              updatePasswordDraft(setConfirmNewPassword, value);
            }}
            autoCapitalize="none"
            autoComplete="new-password"
            secureTextEntry
            textContentType="newPassword"
          />

          {passwordError ? (
            <Typography variant="caption" className="text-destructive">
              {passwordError}
            </Typography>
          ) : null}
          {passwordMessage ? (
            <Typography variant="caption" className="text-primary">
              {passwordMessage}
            </Typography>
          ) : null}

          <Button
            disabled={!isClerkUserLoaded || !canSubmitPassword}
            label={
              passwordBusy
                ? t("account.passwordUpdating")
                : hasExistingPassword
                  ? t("account.changePassword")
                  : t("account.setPassword")
            }
            onPress={() => {
              void handlePasswordSave();
            }}
          />
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

function readClerkError(error: unknown, fallback: string) {
  if (error instanceof Error) {
    if (isClerkAPIResponseError(error) && error.errors[0]?.longMessage) {
      return error.errors[0].longMessage;
    }
    return error.message;
  }
  return fallback;
}

function ReadonlyField({ label, value }: { label: string; value: string }) {
  return (
    <View className="rounded-2xl border border-border bg-muted/10 px-4 py-3">
      <Typography variant="label">{label}</Typography>
      <Typography variant="body" className="mt-1 font-semibold">
        {value}
      </Typography>
    </View>
  );
}
