import React, { useState } from "react";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { View } from "react-native";

import type { CompanyRole } from "@/api/contracts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectableChip } from "@/components/ui/selectable-chip";
import { Typography } from "@/components/ui/typography";
import { parseCompanyInviteCsv } from "@/features/company/company-invite-csv";
import { useI18n } from "@/i18n/i18n-provider";
import { useKompleteFlow } from "@/state/kompleteflow-provider";

type CompanyMemberFormProps = {
  onSuccess?: () => void;
  submitLabel?: string;
};

type InviteMode = "single" | "csv";

type FieldErrors = {
  email?: string;
  csv?: string;
};

export function CompanyMemberForm({
  onSuccess,
  submitLabel,
}: CompanyMemberFormProps) {
  const { t } = useI18n();
  const { inviteCompanyMember, inviteCompanyMembersBulk, projects } =
    useKompleteFlow();

  const [mode, setMode] = useState<InviteMode>("single");
  const [email, setEmail] = useState("");
  const [csvFileName, setCsvFileName] = useState<string | null>(null);
  const [csvEmails, setCsvEmails] = useState<string[]>([]);
  const [csvInvalidEmails, setCsvInvalidEmails] = useState<string[]>([]);
  const [role, setRole] = useState<CompanyRole>("user");
  const [projectIds, setProjectIds] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isImportingCsv, setIsImportingCsv] = useState(false);

  async function handleImportCsv() {
    try {
      setIsImportingCsv(true);
      setError(null);
      const result = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled) {
        return;
      }

      const asset = result.assets[0];
      const file = new File(asset.uri);
      const parsed = parseCompanyInviteCsv(await file.text());

      setCsvFileName(asset.name ?? "import.csv");
      setCsvEmails(parsed.emails);
      setCsvInvalidEmails(parsed.invalidEmails);
      setFieldErrors((previous) => ({
        ...previous,
        csv:
          parsed.emails.length > 0
            ? undefined
            : t("company.inviteRequiredCsv"),
      }));
    } catch (nextError) {
      setError(
        nextError instanceof Error
          ? nextError.message
          : t("company.importFailed"),
      );
    } finally {
      setIsImportingCsv(false);
    }
  }

  async function handleSubmit() {
    const normalizedEmail = email.trim().toLowerCase();
    const nextFieldErrors: FieldErrors =
      mode === "single"
        ? {
            email: normalizedEmail ? undefined : t("projectSettings.emailRequired"),
          }
        : {
            csv:
              csvEmails.length > 0
                ? undefined
                : t("company.inviteRequiredCsv"),
          };

    setFieldErrors(nextFieldErrors);
    setError(null);

    if (nextFieldErrors.email || nextFieldErrors.csv) {
      return;
    }

    try {
      setIsSubmitting(true);
      if (mode === "single") {
        await inviteCompanyMember({
          email: normalizedEmail,
          role,
          projectIds,
        });
        setEmail("");
      } else {
        await inviteCompanyMembersBulk({
          emails: csvEmails,
          role,
          projectIds,
        });
        setCsvFileName(null);
        setCsvEmails([]);
        setCsvInvalidEmails([]);
      }
      setRole("user");
      setProjectIds([]);
      onSuccess?.();
    } catch (nextError) {
      setError(
        nextError instanceof Error
          ? nextError.message
          : t("company.inviteFailed"),
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <View className="gap-5">
      <View className="gap-2">
        <Typography
          variant="caption"
          className="font-bold text-muted-foreground"
        >
          {t("company.inviteMode")}
        </Typography>
        <View className="flex-row gap-2">
          <RoleOption
            active={mode === "single"}
            label={t("company.inviteSingle")}
            onPress={() => {
              setMode("single");
              setFieldErrors((previous) => ({ ...previous, csv: undefined }));
            }}
          />
          <RoleOption
            active={mode === "csv"}
            label={t("company.inviteCsv")}
            onPress={() => {
              setMode("csv");
              setFieldErrors((previous) => ({ ...previous, email: undefined }));
            }}
          />
        </View>
      </View>

      {mode === "single" ? (
        <Input
          accessibilityLabel={t("common.email")}
          autoCapitalize="none"
          autoCorrect={false}
          error={fieldErrors.email}
          keyboardType="email-address"
          label={t("common.email")}
          onChangeText={(value) => {
            setEmail(value);
            setFieldErrors((previous) => ({ ...previous, email: undefined }));
          }}
          placeholder="teammate@example.com"
          value={email}
        />
      ) : (
        <View className="gap-3">
          <Button
            disabled={isImportingCsv}
            label={
              isImportingCsv ? t("company.importingCsv") : t("company.importCsv")
            }
            onPress={() => void handleImportCsv()}
            variant="secondary"
          />
          <Typography variant="caption" className="text-muted-foreground">
            {t("company.inviteCsvHelp")}
          </Typography>
          {fieldErrors.csv ? (
            <Typography variant="caption" className="text-destructive">
              {fieldErrors.csv}
            </Typography>
          ) : null}
          {csvFileName ? (
            <View className="rounded-[22px] border border-border bg-muted/20 p-4">
              <Typography variant="body" className="font-semibold">
                {csvFileName}
              </Typography>
              <Typography variant="caption" className="mt-2">
                {t("company.inviteCsvValid", { count: csvEmails.length })}
                {csvInvalidEmails.length > 0
                  ? ` · ${t("company.inviteCsvInvalid", {
                      count: csvInvalidEmails.length,
                    })}`
                  : ""}
              </Typography>
              {csvEmails.length > 0 ? (
                <Typography
                  variant="caption"
                  className="mt-2 text-muted-foreground"
                >
                  {t("company.inviteCsvPreview", {
                    emails: csvEmails.slice(0, 5).join(", "),
                    more: csvEmails.length > 5 ? "..." : "",
                  })}
                </Typography>
              ) : null}
              {csvInvalidEmails.length > 0 ? (
                <Typography variant="caption" className="mt-2 text-destructive">
                  {t("company.invalidEmails", {
                    emails: csvInvalidEmails.slice(0, 3).join(", "),
                    more: csvInvalidEmails.length > 3 ? "..." : "",
                  })}
                </Typography>
              ) : null}
            </View>
          ) : null}
        </View>
      )}

      <View className="gap-2">
        <Typography
          variant="caption"
          className="font-bold text-muted-foreground"
        >
          {t("projectSettings.projectRole")}
        </Typography>
        <View className="flex-row gap-2">
          <RoleOption
            active={role === "user"}
            label={t("roles.user")}
            onPress={() => setRole("user")}
          />
          <RoleOption
            active={role === "admin"}
            label={t("roles.admin")}
            onPress={() => setRole("admin")}
          />
        </View>
      </View>

      <View className="gap-2">
        <Typography
          variant="caption"
          className="font-bold text-muted-foreground"
        >
          {t("company.addToProjects")}
        </Typography>
        <Typography variant="caption" className="text-muted-foreground">
          {t("company.inviteProjectHelp")}
        </Typography>
        <View className="flex-row flex-wrap gap-2">
          {projects.length === 0 ? (
            <Typography variant="caption" className="text-muted-foreground">
              {t("company.noProjects")}
            </Typography>
          ) : (
            projects.map((project) => {
              const active = projectIds.includes(project.id);
              return (
                <SelectableChip
                  key={project.id}
                  active={active}
                  label={project.name}
                  onPress={() => {
                    setProjectIds((previous) =>
                      previous.includes(project.id)
                        ? previous.filter(
                            (candidate) => candidate !== project.id,
                          )
                        : [...previous, project.id],
                    );
                  }}
                />
              );
            })
          )}
        </View>
      </View>

      {error ? (
        <Typography variant="caption" className="text-destructive">
          {error}
        </Typography>
      ) : null}

      <Button
        disabled={isSubmitting}
        label={
          isSubmitting
            ? mode === "single"
              ? t("company.inviteSending")
              : t("company.invitesSending")
            : mode === "single"
              ? (submitLabel ?? t("company.inviteSend"))
              : csvEmails.length > 0
                ? t("company.inviteSendCount", { count: csvEmails.length })
                : t("company.inviteSendMany")
        }
        onPress={() => void handleSubmit()}
      />
    </View>
  );
}

function RoleOption({
  active,
  label,
  onPress,
}: {
  active: boolean;
  label: string;
  onPress: () => void;
}) {
  return <SelectableChip active={active} label={label} onPress={onPress} />;
}
