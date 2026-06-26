import * as Clipboard from "expo-clipboard";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Linking, Platform, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Copy,
  ExternalLink,
  Link2,
  Trash2,
} from "lucide-react-native";

import { buildProjectShareURL } from "@/api/client";
import type { ApiProjectShareListItem } from "@/api/contracts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { withWebContentFrame } from "@/components/ui/content-frame";
import { Typography } from "@/components/ui/typography";
import { useTheme } from "@/hooks/use-theme";
import { useI18n } from "@/i18n/i18n-provider";
import { useKompleteFlow } from "@/state/kompleteflow-provider";

type SharedLinksScreenProps = Record<string, never>;

export function SharedLinksScreen(_props: SharedLinksScreenProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const { activeCompanyId, companies, deleteProjectShare, listProjectShares } =
    useKompleteFlow();
  const activeCompany =
    companies.find((company) => company.company.id === activeCompanyId)
      ?.company ?? null;

  const [shares, setShares] = useState<ApiProjectShareListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [busyShareId, setBusyShareId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const listProjectSharesRef = useRef(listProjectShares);

  useEffect(() => {
    listProjectSharesRef.current = listProjectShares;
  }, [listProjectShares]);

  const loadShares = useCallback(async () => {
    if (!activeCompanyId) {
      setShares([]);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      const nextShares = await listProjectSharesRef.current();
      setShares(nextShares);
    } catch (nextError) {
      setError(
        nextError instanceof Error
          ? nextError.message
          : t("sharedLinks.loadFailed"),
      );
    } finally {
      setIsLoading(false);
    }
  }, [activeCompanyId, t]);

  useEffect(() => {
    void loadShares();
  }, [loadShares]);

  const headerSummary = useMemo(() => {
    if (isLoading) {
      return t("sharedLinks.loadingActive");
    }
    if (shares.length === 0) {
      return t("sharedLinks.noActive");
    }
    return t("sharedLinks.activeLinks", {
      count: shares.length,
      unit: shares.length === 1 ? "link" : "links",
    });
  }, [isLoading, shares.length, t]);

  async function handleCopy(share: ApiProjectShareListItem) {
    try {
      setError(null);
      const url = buildProjectShareURL(share.token);
      if (Platform.OS === "ios") {
        await Clipboard.setUrlAsync(url);
      } else {
        await Clipboard.setStringAsync(url);
      }
      setMessage(t("sharedLinks.copied"));
    } catch (nextError) {
      setError(
        nextError instanceof Error ? nextError.message : t("sharedLinks.copyFailed"),
      );
    }
  }

  async function handleOpen(share: ApiProjectShareListItem) {
    try {
      setError(null);
      await Linking.openURL(buildProjectShareURL(share.token));
    } catch (nextError) {
      setError(
        nextError instanceof Error ? nextError.message : t("sharedLinks.openFailed"),
      );
    }
  }

  async function handleDelete(share: ApiProjectShareListItem) {
    try {
      setBusyShareId(share.id);
      setError(null);
      setMessage(null);
      await deleteProjectShare(share.id);
      setShares((previous) => previous.filter((entry) => entry.id !== share.id));
    } catch (nextError) {
      setError(
        nextError instanceof Error
          ? nextError.message
          : t("sharedLinks.deleteFailed"),
      );
    } finally {
      setBusyShareId(null);
    }
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-5 px-5 pb-12 pt-4"
        contentContainerStyle={withWebContentFrame()}
      >
        <Card className="p-5">
          <Typography variant="label">{t("common.workspace")}</Typography>
          <Typography variant="h1" className="mt-2">
            {t("settings.sharedLinks")}
          </Typography>
          <Typography variant="body" className="mt-2 text-muted-foreground">
            {t("sharedLinks.headerCopy", {
              workspace: activeCompany?.name ?? t("common.workspaceFallback"),
            })}
          </Typography>
          <Typography variant="caption" className="mt-3">
            {headerSummary}
          </Typography>
        </Card>

        {error ? (
          <Typography variant="caption" className="text-destructive">
            {error}
          </Typography>
        ) : null}
        {message ? (
          <Typography variant="caption" className="text-primary">
            {message}
          </Typography>
        ) : null}

        {isLoading ? (
          <Card className="p-5">
            <Typography variant="body" className="text-muted-foreground">
              {t("sharedLinks.loading")}
            </Typography>
          </Card>
        ) : shares.length === 0 ? (
          <Card className="items-center p-6">
            <View className="h-12 w-12 items-center justify-center rounded-full bg-muted/30">
              <Link2 size={22} color={theme.foreground} />
            </View>
            <Typography variant="h3" className="mt-4">
              {t("sharedLinks.emptyTitle")}
            </Typography>
            <Typography
              variant="body"
              className="mt-2 text-center text-muted-foreground"
            >
              {t("sharedLinks.emptyCopy")}
            </Typography>
          </Card>
        ) : (
          <View className="gap-4">
            {shares.map((share) => {
              const isDeleting = busyShareId === share.id;
              return (
                <Card key={share.id} className="p-5">
                  <Typography variant="h3">{share.project_name}</Typography>
                  <Typography
                    variant="caption"
                    className="mt-2 text-muted-foreground"
                  >
                    {t("sharedLinks.created", {
                      date: formatDateTime(share.created_at),
                    })}
                  </Typography>
                  <Typography variant="caption" className="mt-1">
                    {share.include_description
                      ? t("sharedLinks.descriptionVisible")
                      : t("sharedLinks.descriptionHidden")}
                    {" · "}
                    {formatExpiry(share.expires_at, t)}
                  </Typography>

                  <View className="mt-5 flex-row flex-wrap gap-3">
                    <Button
                      accessibilityLabel={t("sharedLinks.copyFor", {
                        project: share.project_name,
                      })}
                      icon={<Copy size={16} color={theme.foreground} />}
                      label={t("sharedLinks.copy")}
                      size="sm"
                      variant="secondary"
                      onPress={() => {
                        void handleCopy(share);
                      }}
                    />
                    <Button
                      accessibilityLabel={t("sharedLinks.openFor", {
                        project: share.project_name,
                      })}
                      icon={
                        <ExternalLink size={16} color={theme.foreground} />
                      }
                      label={t("sharedLinks.open")}
                      size="sm"
                      variant="secondary"
                      onPress={() => {
                        void handleOpen(share);
                      }}
                    />
                    <Button
                      accessibilityLabel={t("sharedLinks.deleteFor", {
                        project: share.project_name,
                      })}
                      icon={<Trash2 size={16} color={theme.card} />}
                      label={
                        isDeleting
                          ? t("sharedLinks.deleting")
                          : t("sharedLinks.delete")
                      }
                      size="sm"
                      variant="destructive"
                      disabled={isDeleting}
                      onPress={() => {
                        void handleDelete(share);
                      }}
                    />
                  </View>
                </Card>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function formatDateTime(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return parsed.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatExpiry(value: string | undefined, t: ReturnType<typeof useI18n>["t"]) {
  if (!value) {
    return t("sharedLinks.neverExpires");
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return t("sharedLinks.expiresRaw", { value });
  }
  if (parsed.getTime() <= Date.now()) {
    return t("sharedLinks.expired");
  }
  return t("sharedLinks.expires", {
    date: parsed.toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }),
  });
}
