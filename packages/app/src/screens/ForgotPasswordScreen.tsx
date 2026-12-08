import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text } from "react-native";
import { AuthLayout } from "@/components/AuthLayout";
import { TextField } from "@/components/TextField";
import { Routes } from "@/constants/routes.constants";
import { I18nNamespace } from "@/i18n/i18n.constants";
import {
  AnalyticsEvents,
  trackAppEvent,
  useTrackScreenView,
} from "@/lib/analytics";
import { postApiV1AuthForgotPassword } from "@/lib/api-client";
import { authApiHeaders } from "@/lib/api-client/auth-api-headers";
import { getErrorMessage } from "@/lib/getErrorMessage";
import { Button } from "../components/Button";
import { spacing, typography } from "../theme/theme";
import { useTheme } from "../theme/useTheme";

export const ForgotPasswordScreen = () => {
  const { t } = useTranslation(I18nNamespace.Auth);
  const { theme } = useTheme();
  useTrackScreenView(Routes.FORGOT_PASSWORD, { title: "Forgot password" });

  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submit = async () => {
    setError(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError(t("enterEmail"));
      return;
    }

    setIsSubmitting(true);
    try {
      const { error: apiError, response } = await postApiV1AuthForgotPassword({
        headers: authApiHeaders(),
        body: { email: trimmedEmail },
      });
      if (apiError) {
        void trackAppEvent(AnalyticsEvents.AUTH_PASSWORD_RESET_REQUEST_FAILED, {
          reason: "api_error",
          ...(response?.status !== undefined
            ? { status_code: response.status }
            : {}),
        });
        setError(getErrorMessage(apiError));
        return;
      }
      void trackAppEvent(AnalyticsEvents.AUTH_PASSWORD_RESET_REQUEST);
      setSent(true);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout>
      <AuthLayout.Title>{t("forgotPasswordTitle")}</AuthLayout.Title>
      {sent ? (
        <AuthLayout.Body>{t("forgotPasswordSuccess")}</AuthLayout.Body>
      ) : (
        <>
          <AuthLayout.Body>{t("forgotPasswordBody")}</AuthLayout.Body>
          <TextField
            autoCapitalize="none"
            autoCorrect={false}
            editable={!isSubmitting}
            keyboardType="email-address"
            placeholder={t("email")}
            returnKeyType="go"
            value={email}
            onChangeText={setEmail}
            onSubmitEditing={() => {
              if (!isSubmitting) void submit();
            }}
          />
          {error ? (
            <Text style={[styles.error, { color: theme.error }]}>{error}</Text>
          ) : null}
          <Button
            disabled={isSubmitting}
            title={
              isSubmitting
                ? t("forgotPasswordSubmitting")
                : t("forgotPasswordSubmit")
            }
            onPress={() => void submit()}
          />
        </>
      )}
      <Pressable
        accessibilityRole="button"
        hitSlop={8}
        testID="back-to-sign-in"
        onPress={() => router.replace(Routes.LOGIN)}
      >
        <Text style={[styles.link, { color: theme.primary }]}>
          {t("forgotPasswordBackToSignIn")}
        </Text>
      </Pressable>
    </AuthLayout>
  );
};

const styles = StyleSheet.create({
  error: {
    ...typography.caption,
    textAlign: "center",
  },
  link: {
    ...typography.link,
    textAlign: "center",
    marginTop: spacing.sm,
  },
});
