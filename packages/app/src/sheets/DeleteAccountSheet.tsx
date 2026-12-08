import { useMutation } from "@tanstack/react-query";
import { router } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";
import { useSheetRef } from "react-native-actions-sheet";
import { Button } from "@/components/Button";
import { TextField } from "@/components/TextField";
import { Routes } from "@/constants/routes.constants";
import { I18nNamespace } from "@/i18n/i18n.constants";
import { AnalyticsEvents, trackAppEvent } from "@/lib/analytics";
import { deleteApiV1AuthMeMutation } from "@/lib/api-client";
import { useAuth } from "@/lib/auth";
import { getErrorMessage } from "@/lib/getErrorMessage";
import { spacing, typography } from "@/theme/theme";
import { useTheme } from "@/theme/useTheme";
import { ActionSheetFrame } from "./ActionSheetFrame";
import { SheetIds } from "./sheetIds";

export const DeleteAccountSheet = () => {
  const { t } = useTranslation(I18nNamespace.Settings);
  const { theme } = useTheme();
  const sheetRef = useSheetRef(SheetIds.DELETE_ACCOUNT);
  const { signOut } = useAuth();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const { mutateAsync: deleteAccount, isPending } = useMutation(
    deleteApiV1AuthMeMutation(),
  );

  const canSubmit = password.length > 0 && !isPending;

  const confirmDelete = useCallback(async () => {
    if (!canSubmit) {
      return;
    }
    setError(null);

    try {
      await deleteAccount({ body: { password } });
    } catch (err) {
      void trackAppEvent(AnalyticsEvents.AUTH_ACCOUNT_DELETE_FAILED, {
        reason: "api_error",
      });
      setError(getErrorMessage(err));
      return;
    }

    void trackAppEvent(AnalyticsEvents.AUTH_ACCOUNT_DELETE);
    // Clears the token, the offline card cache and the query cache.
    await signOut();
    setPassword("");
    sheetRef.current?.hide();
    router.replace(Routes.LOGIN);
  }, [canSubmit, deleteAccount, password, signOut, sheetRef]);

  const dismiss = useCallback(() => {
    sheetRef.current?.hide();
  }, [sheetRef]);

  return (
    <ActionSheetFrame
      title={t("deleteAccountConfirmTitle")}
      closeAccessibilityLabel={t("closeDeleteAccountSheetA11y")}
      footer={
        <View style={styles.footerButtons}>
          <Button
            testID="confirm-delete-account"
            variant="destructive"
            disabled={!canSubmit}
            title={
              isPending
                ? t("deleteAccountDeleting")
                : t("deleteAccountConfirmYes")
            }
            onPress={() => {
              void confirmDelete();
            }}
          />
          <Button
            variant="secondary"
            title={t("deleteAccountConfirmNo")}
            onPress={dismiss}
          />
        </View>
      }
    >
      <Text style={[styles.message, { color: theme.textSecondary }]}>
        {t("deleteAccountConfirmMessage")}
      </Text>
      <Text style={[styles.label, { color: theme.textPrimary }]}>
        {t("deleteAccountPasswordLabel")}
      </Text>
      <TextField
        accessibilityLabel={t("deleteAccountPasswordLabel")}
        autoCapitalize="none"
        autoCorrect={false}
        editable={!isPending}
        placeholder={t("deleteAccountPasswordPlaceholder")}
        secureTextEntry
        style={[styles.input, { backgroundColor: theme.background }]}
        value={password}
        onChangeText={setPassword}
      />
      {error ? (
        <Text style={[styles.error, { color: theme.error }]}>{error}</Text>
      ) : null}
    </ActionSheetFrame>
  );
};

const styles = StyleSheet.create({
  message: {
    ...typography.body,
  },
  label: {
    ...typography.bodySemibold,
    marginTop: spacing.md,
  },
  input: {
    marginTop: spacing.sm,
  },
  error: {
    ...typography.caption,
    marginTop: spacing.sm,
  },
  footerButtons: {
    gap: spacing.sm,
  },
});
