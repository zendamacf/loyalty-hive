import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text } from "react-native";
import { AuthLayout } from "@/components/AuthLayout";
import { PasswordField } from "@/components/PasswordField";
import { Routes } from "@/constants/routes.constants";
import { I18nNamespace } from "@/i18n/i18n.constants";
import {
  AnalyticsEvents,
  trackAppEvent,
  useTrackScreenView,
} from "@/lib/analytics";
import { postApiV1AuthResetPassword } from "@/lib/api-client";
import { authApiHeaders } from "@/lib/api-client/auth-api-headers";
import { useAuth } from "@/lib/auth";
import {
  getPasswordPolicyFailure,
  PASSWORD_MIN_LENGTH,
} from "@/lib/auth/password-policy";
import { getErrorMessage } from "@/lib/getErrorMessage";
import { Button } from "../components/Button";
import { PasswordPolicyChecklist } from "../components/PasswordPolicyChecklist";
import { typography } from "../theme/theme";
import { useTheme } from "../theme/useTheme";

type Status = "form" | "success" | "error";

export const ResetPasswordScreen = () => {
  const { t } = useTranslation(I18nNamespace.Auth);
  const { theme } = useTheme();
  const { token } = useLocalSearchParams<{ token?: string }>();
  const { signOut } = useAuth();
  useTrackScreenView(Routes.RESET_PASSWORD, { title: "Reset password" });

  const hasToken = typeof token === "string" && token.length > 0;
  const [status, setStatus] = useState<Status>(hasToken ? "form" : "error");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(
    hasToken ? null : t("resetPasswordMissingToken"),
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submit = async () => {
    if (typeof token !== "string" || !token) return;
    setError(null);

    const policyFailure = getPasswordPolicyFailure(password);
    if (policyFailure) {
      setError(
        policyFailure === "too_short"
          ? t("passwordPolicy.too_short", { count: PASSWORD_MIN_LENGTH })
          : t(`passwordPolicy.${policyFailure}`),
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const { error: apiError, response } = await postApiV1AuthResetPassword({
        headers: authApiHeaders(),
        body: { token, password },
      });

      if (apiError) {
        void trackAppEvent(AnalyticsEvents.AUTH_PASSWORD_RESET_FAILED, {
          reason: "api_error",
          ...(response?.status !== undefined
            ? { status_code: response.status }
            : {}),
        });
        if (response?.status === 400) {
          setStatus("error");
          setError(t("resetPasswordFailed"));
        } else {
          setError(getErrorMessage(apiError));
        }
        return;
      }

      void trackAppEvent(AnalyticsEvents.AUTH_PASSWORD_RESET);
      // The server revoked all earlier sessions, so drop any local token too.
      await signOut();
      setStatus("success");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout>
      {status === "form" ? (
        <>
          <AuthLayout.Title>{t("resetPasswordTitle")}</AuthLayout.Title>
          <AuthLayout.Body>{t("resetPasswordBody")}</AuthLayout.Body>
          <PasswordField
            editable={!isSubmitting}
            placeholder={t("newPassword")}
            returnKeyType="go"
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={() => {
              if (!isSubmitting) void submit();
            }}
          />
          <PasswordPolicyChecklist password={password} />
          {error ? (
            <Text style={[styles.error, { color: theme.error }]}>{error}</Text>
          ) : null}
          <Button
            disabled={isSubmitting}
            title={
              isSubmitting
                ? t("resetPasswordSubmitting")
                : t("resetPasswordSubmit")
            }
            onPress={() => void submit()}
          />
        </>
      ) : null}
      {status === "success" ? (
        <>
          <AuthLayout.Title>{t("resetPasswordSuccess")}</AuthLayout.Title>
          <Button
            title={t("resetPasswordSignIn")}
            onPress={() => router.replace(Routes.LOGIN)}
          />
        </>
      ) : null}
      {status === "error" ? (
        <>
          <AuthLayout.Title>{t("resetPasswordFailedTitle")}</AuthLayout.Title>
          {error ? (
            <AuthLayout.Body tone="error">{error}</AuthLayout.Body>
          ) : null}
          <Button
            title={t("resetPasswordRequestNew")}
            onPress={() => router.replace(Routes.FORGOT_PASSWORD)}
          />
        </>
      ) : null}
    </AuthLayout>
  );
};

const styles = StyleSheet.create({
  error: {
    ...typography.caption,
    textAlign: "center",
  },
});
