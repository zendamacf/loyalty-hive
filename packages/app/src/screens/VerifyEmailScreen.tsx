import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator } from "react-native";
import { AuthLayout } from "@/components/AuthLayout";
import { Routes } from "@/constants/routes.constants";
import { I18nNamespace } from "@/i18n/i18n.constants";
import {
  AnalyticsEvents,
  trackAppEvent,
  useTrackScreenView,
} from "@/lib/analytics";
import { postApiV1AuthVerifyEmail } from "@/lib/api-client";
import { authApiHeaders } from "@/lib/api-client/auth-api-headers";
import { useAuth } from "@/lib/auth";
import { getErrorMessage } from "@/lib/getErrorMessage";
import { Button } from "../components/Button";
import { useTheme } from "../theme/useTheme";

const MISSING_TOKEN = Symbol("missing token");

export const VerifyEmailScreen = () => {
  const { t } = useTranslation(I18nNamespace.Auth);
  const { theme } = useTheme();
  const { token } = useLocalSearchParams<{ token?: string }>();
  const { isAuthenticated, refreshUser } = useAuth();
  useTrackScreenView(Routes.VERIFY_EMAIL, { title: "Verify email" });

  const [status, setStatus] = useState<"loading" | "success" | "error">(
    "loading",
  );
  /** Undefined shows the generic failure message. */
  const [error, setError] = useState<unknown>();

  // Read at the time of the response: the session may be restored while the request runs.
  const isAuthenticatedRef = useRef(isAuthenticated);
  isAuthenticatedRef.current = isAuthenticated;

  // Runs once per token. It must not run again when the session or language loads.
  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      if (!token || typeof token !== "string") {
        void trackAppEvent(AnalyticsEvents.AUTH_EMAIL_VERIFY_FAILED, {
          reason: "missing_token",
        });
        setStatus("error");
        setError(MISSING_TOKEN);
        return;
      }

      const {
        data,
        error: apiError,
        response,
      } = await postApiV1AuthVerifyEmail({
        headers: authApiHeaders(),
        body: { token },
      });
      if (cancelled) return;

      if (apiError || !data?.verified) {
        void trackAppEvent(AnalyticsEvents.AUTH_EMAIL_VERIFY_FAILED, {
          reason: apiError ? "api_error" : "invalid_response",
          ...(response?.status !== undefined
            ? { status_code: response.status }
            : {}),
        });
        setStatus("error");
        // A 400 is a bad or expired link: show the translated message, not the API text.
        setError(response?.status === 400 ? undefined : apiError);
        return;
      }

      if (isAuthenticatedRef.current) {
        await refreshUser();
      }
      void trackAppEvent(AnalyticsEvents.AUTH_EMAIL_VERIFY);
      setStatus("success");
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [token, refreshUser]);

  const errorMessage =
    error === MISSING_TOKEN
      ? t("verifyEmailMissingToken")
      : error
        ? getErrorMessage(error)
        : t("verifyEmailFailed");

  const goNext = () => {
    if (isAuthenticated) {
      router.replace(Routes.CARDS);
      return;
    }
    router.replace(Routes.LOGIN);
  };

  return (
    <AuthLayout centered>
      {status === "loading" ? (
        <>
          <ActivityIndicator color={theme.primary} />
          <AuthLayout.Body>{t("verifyEmailWorking")}</AuthLayout.Body>
        </>
      ) : null}
      {status === "success" ? (
        <>
          <AuthLayout.Title>{t("verifyEmailSuccess")}</AuthLayout.Title>
          <Button title={t("verifyEmailContinue")} onPress={goNext} />
        </>
      ) : null}
      {status === "error" ? (
        <>
          <AuthLayout.Title>{t("verifyEmailFailedTitle")}</AuthLayout.Title>
          <AuthLayout.Body tone="error">{errorMessage}</AuthLayout.Body>
          <Button
            title={t("verifyEmailBackToSignIn")}
            onPress={() => router.replace(Routes.LOGIN)}
          />
        </>
      ) : null}
    </AuthLayout>
  );
};
