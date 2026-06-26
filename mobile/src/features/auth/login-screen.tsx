import {
  isClerkAPIResponseError,
  useSignIn,
  useSSO,
} from "@clerk/clerk-expo";
import type { OAuthStrategy } from "@clerk/shared/types";
import * as ExpoLinking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { withWebContentFrame } from "@/components/ui/content-frame";
import { Input } from "@/components/ui/input";
import { Typography } from "@/components/ui/typography";
import { SUPPORT_MAILTO_URL } from "@/config/support";
import { useI18n } from "@/i18n/i18n-provider";

const GOOGLE_OAUTH_REDIRECT_PATH = "oauth-native-callback";
const GOOGLE_OAUTH_NATIVE_REDIRECT_URL = "kompleteflow://oauth-native-callback";

WebBrowser.maybeCompleteAuthSession();

type LoginScreenProps = {
  onSuccess?: () => void;
  isTransitioning?: boolean;
  recoveryError?: string | null;
};

type SignInVerificationStrategy =
  | "email_code"
  | "phone_code"
  | "totp"
  | "backup_code";

type SignInVerificationState = {
  stage: "first" | "second";
  strategy: SignInVerificationStrategy;
  message: string;
};

type SignInFactorLike = {
  strategy: string;
  emailAddressId?: string;
  phoneNumberId?: string;
  safeIdentifier?: string;
};

type SignInAttemptLike = {
  status: string | null;
  createdSessionId: string | null;
  supportedIdentifiers?: string[] | null;
  supportedFirstFactors: SignInFactorLike[] | null;
  supportedSecondFactors: SignInFactorLike[] | null;
};

type SignInAttemptOptions = {
  identifier?: string;
  password?: string;
  preparedFirstFactor?: SignInVerificationStrategy;
};

export function LoginScreen({
  onSuccess,
  isTransitioning = false,
  recoveryError = null,
}: LoginScreenProps) {
  const { isLoaded: isSignInLoaded, setActive: setActiveSignIn, signIn } =
    useSignIn();
  const { startSSOFlow } = useSSO();
  const { t } = useI18n();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [signInVerification, setSignInVerification] =
    useState<SignInVerificationState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isVerificationStep = signInVerification !== null;
  const isAuthHandoff = isTransitioning && !isVerificationStep;
  const isBusy = isSubmitting || isTransitioning;
  const actionLabel =
    signInVerification
      ? isBusy
        ? t("login.verifying")
        : signInVerification.strategy === "backup_code"
          ? t("login.verifyBackup")
          : t("login.verifyCode")
      : isBusy
        ? t("login.signingIn")
        : t("login.enterWorkspace");

  const displayedError = recoveryError ?? error;
  const headingDescription = isAuthHandoff
    ? t("login.loadingWorkspace")
    : signInVerification
      ? signInVerification.message
      : null;

  function beginAuthHandoff() {
    setSignInVerification(null);
    setVerificationCode("");
    setError(null);
  }

  async function finalizeSignInAttempt(
    attempt: SignInAttemptLike,
    options?: SignInAttemptOptions,
  ) {
    if (attempt.status === "complete" && attempt.createdSessionId) {
      if (!setActiveSignIn) {
        throw new Error(t("login.unableActivate"));
      }
      await setActiveSignIn({ session: attempt.createdSessionId });
      beginAuthHandoff();
      onSuccess?.();
      return;
    }
    await startSignInVerification(attempt, options);
  }

  async function startSignInVerification(
    attempt: SignInAttemptLike,
    options?: SignInAttemptOptions,
  ) {
    if (!signIn) {
      throw new Error(t("login.readyError"));
    }
    const normalizedIdentifier = options?.identifier?.trim() ?? identifier.trim();
    const normalizedPassword = options?.password?.trim() ?? password.trim();

    if (attempt.status === "needs_first_factor") {
      if (
        attempt.supportedFirstFactors?.some(
          (factor) => factor.strategy === "password",
        )
      ) {
        if (!normalizedPassword) {
          throw new Error(t("login.passwordRequired"));
        }
        const nextAttempt = await signIn.attemptFirstFactor({
          strategy: "password",
          password: normalizedPassword,
        });
        await finalizeSignInAttempt(
          {
            status: nextAttempt.status,
            createdSessionId: nextAttempt.createdSessionId,
            supportedIdentifiers: nextAttempt.supportedIdentifiers,
            supportedFirstFactors: nextAttempt.supportedFirstFactors,
            supportedSecondFactors: nextAttempt.supportedSecondFactors,
          },
          {
            identifier: normalizedIdentifier,
            password: normalizedPassword,
          },
        );
        return;
      }

      const emailCodeFactor = attempt.supportedFirstFactors?.find(
        (factor) => factor.strategy === "email_code",
      );
      if (emailCodeFactor) {
        if (!emailCodeFactor.emailAddressId) {
          throw new Error("Email verification is not available for this account.");
        }
        if (options?.preparedFirstFactor !== "email_code") {
          await signIn.prepareFirstFactor({
            strategy: "email_code",
            emailAddressId: emailCodeFactor.emailAddressId,
          });
        }
        setSignInVerification({
          stage: "first",
          strategy: "email_code",
          message: verificationMessageForFactor(
            "email_code",
            emailCodeFactor.safeIdentifier,
          ),
        });
        setVerificationCode("");
        return;
      }

      const phoneCodeFactor = attempt.supportedFirstFactors?.find(
        (factor) => factor.strategy === "phone_code",
      );
      if (phoneCodeFactor) {
        if (!phoneCodeFactor.phoneNumberId) {
          throw new Error("Phone verification is not available for this account.");
        }
        if (options?.preparedFirstFactor !== "phone_code") {
          await signIn.prepareFirstFactor({
            strategy: "phone_code",
            phoneNumberId: phoneCodeFactor.phoneNumberId,
          });
        }
        setSignInVerification({
          stage: "first",
          strategy: "phone_code",
          message: verificationMessageForFactor(
            "phone_code",
            phoneCodeFactor.safeIdentifier,
          ),
        });
        setVerificationCode("");
        return;
      }
    }

    if (
      attempt.status === "needs_second_factor" ||
      attempt.status === "needs_client_trust"
    ) {
      const emailCodeFactor = attempt.supportedSecondFactors?.find(
        (factor) => factor.strategy === "email_code",
      );
      if (emailCodeFactor) {
        if (!emailCodeFactor.emailAddressId) {
          throw new Error("Email verification is not available for this account.");
        }
        await signIn.prepareSecondFactor({
          strategy: "email_code",
          emailAddressId: emailCodeFactor.emailAddressId,
        });
        setSignInVerification({
          stage: "second",
          strategy: "email_code",
          message: verificationMessageForFactor(
            "email_code",
            emailCodeFactor.safeIdentifier,
          ),
        });
        setVerificationCode("");
        return;
      }

      const phoneCodeFactor = attempt.supportedSecondFactors?.find(
        (factor) => factor.strategy === "phone_code",
      );
      if (phoneCodeFactor) {
        if (!phoneCodeFactor.phoneNumberId) {
          throw new Error("Phone verification is not available for this account.");
        }
        await signIn.prepareSecondFactor({
          strategy: "phone_code",
          phoneNumberId: phoneCodeFactor.phoneNumberId,
        });
        setSignInVerification({
          stage: "second",
          strategy: "phone_code",
          message: verificationMessageForFactor(
            "phone_code",
            phoneCodeFactor.safeIdentifier,
          ),
        });
        setVerificationCode("");
        return;
      }

      if (
        attempt.supportedSecondFactors?.some(
          (factor) => factor.strategy === "totp",
        )
      ) {
        setSignInVerification({
          stage: "second",
          strategy: "totp",
          message: verificationMessageForFactor("totp"),
        });
        setVerificationCode("");
        return;
      }

      if (
        attempt.supportedSecondFactors?.some(
          (factor) => factor.strategy === "backup_code",
        )
      ) {
        setSignInVerification({
          stage: "second",
          strategy: "backup_code",
          message: verificationMessageForFactor("backup_code"),
        });
        setVerificationCode("");
        return;
      }
    }

    if (attempt.status === "needs_new_password") {
      throw new Error(t("login.resetRequired"));
    }

    throw new Error(
      unsupportedSignInMessage(attempt, normalizedIdentifier),
    );
  }

  async function verifySignInCode() {
    if (!signInVerification || !signIn) {
      return;
    }
    const code = verificationCode.trim();
    if (!code) {
      setError(
        signInVerification.strategy === "backup_code"
          ? "Backup code is required."
          : "Verification code is required.",
      );
      return;
    }

    const attempt =
      signInVerification.stage === "first"
        ? await signIn.attemptFirstFactor({
            strategy: signInVerification.strategy as "email_code" | "phone_code",
            code,
          })
        : await signIn.attemptSecondFactor({
            strategy: signInVerification.strategy,
            code,
          });

    await finalizeSignInAttempt({
      status: attempt.status,
      createdSessionId: attempt.createdSessionId,
      supportedIdentifiers: attempt.supportedIdentifiers,
      supportedFirstFactors: attempt.supportedFirstFactors,
      supportedSecondFactors: attempt.supportedSecondFactors,
    });
  }

  async function handleSubmit() {
    const normalizedIdentifier = identifier.trim();
    const normalizedPassword = password.trim();

    if (!normalizedIdentifier) {
      setError("Email or username is required.");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      if (!isSignInLoaded || !signIn || !setActiveSignIn) {
        return;
      }
      if (signInVerification) {
        await verifySignInCode();
        return;
      }
      const isPasswordSignIn = normalizedPassword.length > 0;
      const attempt = isPasswordSignIn
        ? await createPasswordSignInAttempt({
            identifier: normalizedIdentifier,
            password: normalizedPassword,
            signIn,
          })
        : await createEmailCodeSignInAttempt({
            identifier: normalizedIdentifier,
            signIn,
          });
      await finalizeSignInAttempt({
        status: attempt.status,
        createdSessionId: attempt.createdSessionId,
        supportedIdentifiers: attempt.supportedIdentifiers,
        supportedFirstFactors: attempt.supportedFirstFactors,
        supportedSecondFactors: attempt.supportedSecondFactors,
      }, {
        identifier: normalizedIdentifier,
        password: normalizedPassword,
        preparedFirstFactor: isPasswordSignIn ? undefined : "email_code",
      });
    } catch (nextError) {
      setError(readClerkError(nextError));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleGoogleSignIn() {
    setIsSubmitting(true);
    setError(null);

    try {
      const result = await startSSOFlow({
        strategy: "oauth_google",
        redirectUrl: googleOAuthRedirectUrl(),
      });

      if (result.createdSessionId) {
        const setActive = result.setActive ?? setActiveSignIn;
        if (!setActive) {
          throw new Error(t("login.unableActivate"));
        }
        await setActive({ session: result.createdSessionId });
        beginAuthHandoff();
        onSuccess?.();
        return;
      }

      const incompleteSignIn = result.signIn;
      if (incompleteSignIn?.status) {
        await finalizeSignInAttempt({
          status: incompleteSignIn.status,
          createdSessionId: incompleteSignIn.createdSessionId,
          supportedIdentifiers: incompleteSignIn.supportedIdentifiers,
          supportedFirstFactors: incompleteSignIn.supportedFirstFactors,
          supportedSecondFactors: incompleteSignIn.supportedSecondFactors,
        });
        return;
      }

      setError(t("login.authFailed"));
    } catch (nextError) {
      setError(readClerkError(nextError));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleContactUs() {
    try {
      setError(null);
      await Linking.openURL(SUPPORT_MAILTO_URL);
    } catch {
      setError(t("login.unableEmail"));
    }
  }

  function resetSignInVerification() {
    setSignInVerification(null);
    setVerificationCode("");
    setError(null);
    setIsSubmitting(false);
  }

  return (
    <SafeAreaView className="flex-1 bg-background">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1"
      >
        <ScrollView
          automaticallyAdjustKeyboardInsets
          className="flex-1"
          contentContainerClassName="flex-grow px-6 pb-8 pt-6"
          contentContainerStyle={withWebContentFrame()}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View className="gap-4">
          <View className="items-center px-4 py-6">
            <View
              accessibilityLabel={t("login.logo")}
              accessible
              className="h-20 w-20 overflow-hidden rounded-[22px] bg-white"
            >
              <Image
                className="h-20 w-20"
                resizeMode="contain"
                source={require("../../../assets/images/login-logo.png")}
              />
            </View>
            <Typography variant="h1" className="mt-5">
              KompleteFlow
            </Typography>
            <Typography variant="subtitle" className="mt-2 text-center">
              {t("login.subtitle")}
            </Typography>
          </View>

          <Card className="p-6">
            <Typography variant="h3">
              {isAuthHandoff ? t("login.handoff") : t("login.heading")}
            </Typography>
            {headingDescription ? (
              <Typography variant="caption" className="mt-1">
                {headingDescription}
              </Typography>
            ) : null}

            {isAuthHandoff ? (
              <View className="mt-8 items-center gap-4 py-6">
                <ActivityIndicator color="#2563EB" size="large" />
                <Typography variant="body" className="text-center text-muted-foreground">
                  {t("login.preparingWorkspace")}
                </Typography>
              </View>
            ) : (
              <View className="mt-6 gap-4">
                <Input
                  accessibilityLabel={t("login.emailOrUsername")}
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!isBusy}
                  onChangeText={setIdentifier}
                  placeholder={t("login.emailOrUsername")}
                  value={identifier}
                />
                {!isVerificationStep ? (
                  <Input
                    accessibilityLabel={t("login.passwordLabel")}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="current-password"
                    editable={!isBusy}
                    onChangeText={setPassword}
                    placeholder={t("login.password")}
                    secureTextEntry
                    textContentType="password"
                    value={password}
                  />
                ) : (
                  <Input
                    accessibilityLabel={
                      signInVerification?.strategy === "backup_code"
                        ? t("login.backupCode")
                        : t("login.verificationCode")
                    }
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete={
                      signInVerification?.strategy === "backup_code"
                        ? undefined
                        : "one-time-code"
                    }
                    editable={!isBusy}
                    keyboardType={
                      signInVerification?.strategy === "backup_code"
                        ? "default"
                        : Platform.OS === "ios"
                          ? "numbers-and-punctuation"
                          : "number-pad"
                    }
                    onChangeText={setVerificationCode}
                    onSubmitEditing={() => void handleSubmit()}
                    placeholder={
                      signInVerification?.strategy === "backup_code"
                        ? "backup code"
                        : "123456"
                    }
                    returnKeyType="done"
                    textContentType={
                      signInVerification?.strategy === "backup_code"
                        ? undefined
                        : "oneTimeCode"
                    }
                    value={verificationCode}
                  />
                )}
              </View>
            )}

            {displayedError ? (
              <Typography variant="caption" className="mt-4 text-destructive">
                {displayedError}
              </Typography>
            ) : null}

            {!isAuthHandoff ? (
              <Button
                className="mt-6"
                label={actionLabel}
                disabled={isBusy}
                onPress={() => void handleSubmit()}
              />
            ) : null}

            {!isAuthHandoff && !isVerificationStep ? (
              <Button
                className="mt-3"
                variant="secondary"
                label={
                  isBusy ? t("login.signingIn") : t("login.continueGoogle")
                }
                disabled={isBusy}
                onPress={() => void handleGoogleSignIn()}
              />
            ) : null}

            {!isAuthHandoff && !isVerificationStep ? (
              <>
                <Button
                  className="mt-3"
                  variant="ghost"
                  label={t("login.contactUs")}
                  disabled={isBusy}
                  style={{ alignSelf: "center" }}
                  testID="login-contact-action"
                  onPress={() => void handleContactUs()}
                />

                <Typography
                  variant="caption"
                  className="mt-4 text-center text-muted-foreground"
                >
                  {t("login.needAccess")}
                </Typography>
              </>
            ) : !isAuthHandoff ? (
              <Button
                className="mt-3"
                variant="ghost"
                label={t("login.backToPassword")}
                disabled={isBusy}
                onPress={() => resetSignInVerification()}
              />
            ) : null}
          </Card>
        </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function readClerkError(error: unknown) {
  if (error instanceof Error) {
    if (isClerkAPIResponseError(error) && error.errors[0]?.longMessage) {
      return error.errors[0].longMessage;
    }
    return error.message;
  }
  return "Authentication failed.";
}

function googleOAuthRedirectUrl() {
  if (Platform.OS === "web") {
    return ExpoLinking.createURL(GOOGLE_OAUTH_REDIRECT_PATH);
  }
  return GOOGLE_OAUTH_NATIVE_REDIRECT_URL;
}

async function createPasswordSignInAttempt({
  identifier,
  password,
  signIn,
}: {
  identifier: string;
  password: string;
  signIn: NonNullable<ReturnType<typeof useSignIn>["signIn"]>;
}) {
  try {
    return await signIn.create({
      strategy: "password",
      identifier,
      password,
    });
  } catch (error) {
    if (isClerkAPIResponseError(error)) {
      throw new Error("Unable to sign in with those credentials.");
    }
    throw error;
  }
}

async function createEmailCodeSignInAttempt({
  identifier,
  signIn,
}: {
  identifier: string;
  signIn: NonNullable<ReturnType<typeof useSignIn>["signIn"]>;
}) {
  try {
    return await signIn.create({
      strategy: "email_code",
      identifier,
    });
  } catch (error) {
    if (isClerkAPIResponseError(error)) {
      throw new Error("Unable to sign in with those credentials.");
    }
    throw error;
  }
}

function looksLikeEmailAddress(value: string) {
  return /^[^\s@]+@[^\s@]+$/.test(value.trim());
}

function describeSupportedIdentifiers(identifiers: string[]) {
  return identifiers
    .map((identifier) => {
      switch (identifier) {
        case "email_address":
          return "email address";
        case "username":
          return "username";
        case "phone_number":
          return "phone number";
        case "web3_wallet":
          return "Web3 wallet";
        default:
          return identifier.replace(/_/g, " ");
      }
    })
    .join(" or ");
}

function isOAuthStrategy(strategy: string): strategy is OAuthStrategy {
  return strategy.startsWith("oauth_");
}

function describeOAuthProvider(strategy: `oauth_${string}`) {
  const provider = strategy.replace(/^oauth_/, "");
  switch (provider) {
    case "google":
      return "Google";
    case "apple":
      return "Apple";
    case "microsoft":
      return "Microsoft";
    case "github":
      return "GitHub";
    default:
      return provider
        .split("_")
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ");
  }
}

function verificationMessageForFactor(
  strategy: SignInVerificationStrategy,
  safeIdentifier?: string,
) {
  switch (strategy) {
    case "email_code":
      return `Enter the verification code sent to ${safeIdentifier ?? "your email"}.`;
    case "phone_code":
      return `Enter the verification code sent to ${safeIdentifier ?? "your phone"}.`;
    case "totp":
      return "Enter the verification code from your authenticator app.";
    case "backup_code":
      return "Enter one of your backup codes.";
  }
}

function unsupportedSignInMessage(
  attempt: SignInAttemptLike,
  identifier?: string,
) {
  const strategies = Array.from(
    new Set(
      [
        ...(attempt.supportedFirstFactors ?? []),
        ...(attempt.supportedSecondFactors ?? []),
      ]
        .map((factor) => factor.strategy)
        .filter(Boolean),
    ),
  );
  const supportedIdentifiers = Array.from(
    new Set((attempt.supportedIdentifiers ?? []).filter(Boolean)),
  );

  if (attempt.status === "needs_identifier") {
    if (
      identifier &&
      !looksLikeEmailAddress(identifier) &&
      supportedIdentifiers.includes("email_address") &&
      !supportedIdentifiers.includes("username")
    ) {
      return "This workspace uses email sign-in. Enter your email address.";
    }
    if (supportedIdentifiers.length > 0) {
      return `This workspace accepts ${describeSupportedIdentifiers(
        supportedIdentifiers,
      )} for sign-in.`;
    }
  }

  if (attempt.status === "needs_client_trust" && strategies.length === 0) {
    return "This account requires device verification before it can sign in.";
  }

  if (strategies.includes("email_link")) {
    return "This account requires an email link to continue. Email-link verification is not available in the mobile app.";
  }

  if (strategies.includes("enterprise_sso") || strategies.includes("saml")) {
    return "This account requires SSO, which is not enabled in this build.";
  }

  const oauthStrategy = strategies.find(
    (strategy): strategy is OAuthStrategy => isOAuthStrategy(strategy),
  );
  if (oauthStrategy) {
    if (oauthStrategy === "oauth_google") {
      return "Use Continue with Google to sign in.";
    }
    return `This account requires ${describeOAuthProvider(
      oauthStrategy,
    )} sign-in, which is not enabled in this build.`;
  }

  if (strategies.includes("passkey")) {
    return "This account requires a passkey. Passkey sign-in is not enabled in this build.";
  }

  if (
    strategies.includes("reset_password_email_code") ||
    strategies.includes("reset_password_phone_code")
  ) {
    return "This account requires a password reset before signing in.";
  }

  if (strategies.length > 0) {
    return `This account requires ${strategies
      .map(describeSignInStrategy)
      .join(", ")}, which this screen does not support yet.`;
  }

  return "Sign-in needs more steps than this screen supports.";
}

function describeSignInStrategy(strategy: string) {
  switch (strategy) {
    case "email_code":
      return "an email verification code";
    case "phone_code":
      return "a phone verification code";
    case "totp":
      return "an authenticator code";
    case "backup_code":
      return "a backup code";
    case "email_link":
      return "an email link";
    case "enterprise_sso":
    case "saml":
      return "single sign-on";
    case "passkey":
      return "a passkey";
    case "reset_password_email_code":
    case "reset_password_phone_code":
      return "a password reset";
    default:
      return strategy.replace(/_/g, " ");
  }
}
