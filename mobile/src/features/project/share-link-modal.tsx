import React, { useEffect, useState } from "react";
import { Modal, Pressable, Switch, View } from "react-native";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ModalRoot } from "@/components/ui/modal-root";
import { Typography } from "@/components/ui/typography";
import { useTheme } from "@/hooks/use-theme";
import { useI18n } from "@/i18n/i18n-provider";
import type { ShareExpiryOption } from "@/api/contracts";

type ShareLinkModalProps = {
  visible: boolean;
  busy?: boolean;
  error?: string | null;
  title: string;
  description: string;
  submitLabel: string;
  onClose: () => void;
  onSubmit: (input: {
    includeDescription: boolean;
    expiry: ShareExpiryOption;
  }) => void;
};

const expiryOptions: {
  value: ShareExpiryOption;
  label: string;
}[] = [
  { value: "24h", label: "24h" },
  { value: "7d", label: "7d" },
  { value: "30d", label: "30d" },
  { value: "never", label: "Never" },
];

export function ShareLinkModal({
  visible,
  busy = false,
  error,
  title,
  description,
  submitLabel,
  onClose,
  onSubmit,
}: ShareLinkModalProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const [includeDescription, setIncludeDescription] = useState(false);
  const [expiry, setExpiry] = useState<ShareExpiryOption>("7d");

  useEffect(() => {
    if (!visible) {
      return;
    }
    setIncludeDescription(false);
    setExpiry("7d");
  }, [visible]);

  return (
    <Modal
      animationType="fade"
      onRequestClose={onClose}
      transparent
      visible={visible}
    >
      <ModalRoot>
        <View className="flex-1 items-center justify-center bg-foreground/35 px-5">
          <Card className="w-full max-w-[420px] gap-5 p-5">
            <View className="gap-2">
              <Typography variant="h3">{title}</Typography>
              <Typography variant="body" className="text-muted-foreground">
                {description}
              </Typography>
            </View>

            <View className="rounded-2xl border border-border bg-muted/10 p-4">
              <View className="flex-row items-center justify-between gap-4">
                <View className="flex-1">
                  <Typography variant="body" className="font-semibold">
                    {t("shareLink.descriptionToggle")}
                  </Typography>
                  <Typography
                    variant="caption"
                    className="mt-1 text-muted-foreground"
                  >
                    {t("shareLink.descriptionToggleCopy")}
                  </Typography>
                </View>
                <Switch
                  accessibilityLabel={t("shareLink.includeDescriptions")}
                  onValueChange={setIncludeDescription}
                  trackColor={{
                    false: `${theme.border}80`,
                    true: `${theme.primary}66`,
                  }}
                  thumbColor={
                    includeDescription ? theme.primary : theme.background
                  }
                  value={includeDescription}
                />
              </View>
            </View>

            <View className="gap-3">
              <Typography variant="body" className="font-semibold">
                {t("shareLink.linkValidity")}
              </Typography>
              <View className="flex-row flex-wrap gap-2">
                {expiryOptions.map((option) => {
                  const active = option.value === expiry;
                  return (
                    <Pressable
                      key={option.value}
                      accessibilityLabel={t("shareLink.expiry", {
                        expiry:
                          option.value === "never"
                            ? t("shareLink.never")
                            : option.label,
                      })}
                      className={`rounded-full border px-4 py-2.5 ${
                        active
                          ? "border-primary bg-primary/10"
                          : "border-border"
                      }`}
                      onPress={() => setExpiry(option.value)}
                    >
                      <Typography
                        variant="caption"
                        className={active ? "text-primary font-semibold" : ""}
                      >
                        {option.value === "never"
                          ? t("shareLink.never")
                          : option.label}
                      </Typography>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {error ? (
              <Typography variant="caption" className="text-destructive">
                {error}
              </Typography>
            ) : null}

            <View className="flex-row items-center justify-end gap-3">
              <Button
                accessibilityLabel={t("shareLink.cancel")}
                className="px-4"
                disabled={busy}
                label={t("common.cancel")}
                onPress={onClose}
                variant="secondary"
              />
              <Button
                accessibilityLabel={t("shareLink.create")}
                disabled={busy}
                label={busy ? t("shareLink.creating") : submitLabel}
                onPress={() => onSubmit({ includeDescription, expiry })}
              />
            </View>
          </Card>
        </View>
      </ModalRoot>
    </Modal>
  );
}
