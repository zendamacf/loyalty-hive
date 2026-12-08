import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Alert, StyleSheet, Text, View } from "react-native";
import { useSheetPayload, useSheetRef } from "react-native-actions-sheet";
import { Button } from "@/components/Button";
import { Routes } from "@/constants/routes.constants";
import { I18nNamespace } from "@/i18n/i18n.constants";
import { AnalyticsEvents, trackAppEvent } from "@/lib/analytics";
import {
  deleteApiV1CardsByIdMutation,
  getApiV1CardsQueryKey,
} from "@/lib/api-client";
import { getErrorMessage } from "@/lib/getErrorMessage";
import { spacing, typography } from "@/theme/theme";
import { useTheme } from "@/theme/useTheme";
import { ActionSheetFrame } from "./ActionSheetFrame";
import { SheetIds } from "./sheetIds";

export const DeleteCardSheet = () => {
  const { t } = useTranslation(I18nNamespace.Cards);
  const { theme } = useTheme();
  const sheetRef = useSheetRef(SheetIds.DELETE_CARD);
  const { cardId = "" } = useSheetPayload(SheetIds.DELETE_CARD) ?? {};
  const queryClient = useQueryClient();

  const { mutateAsync: deleteCard, isPending: isDeleting } = useMutation({
    ...deleteApiV1CardsByIdMutation(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: getApiV1CardsQueryKey() });
    },
  });

  const confirmDelete = useCallback(async () => {
    if (!cardId || isDeleting) {
      return;
    }

    try {
      await deleteCard({ path: { id: cardId } });
      void trackAppEvent(AnalyticsEvents.CARD_DELETE, { card_id: cardId });
      sheetRef.current?.hide();
      router.dismissTo(Routes.CARDS);
    } catch (err) {
      Alert.alert(t("deleteCardErrorTitle"), getErrorMessage(err));
    }
  }, [cardId, deleteCard, isDeleting, sheetRef, t]);

  const dismiss = useCallback(() => {
    sheetRef.current?.hide();
  }, [sheetRef]);

  return (
    <ActionSheetFrame
      title={t("deleteCardConfirmTitle")}
      closeAccessibilityLabel={t("closeDeleteCardSheetA11y")}
      footer={
        <View style={styles.footerButtons}>
          <Button
            testID="confirm-delete-card"
            variant="destructive"
            disabled={!cardId || isDeleting}
            title={t("deleteCardConfirmYes")}
            onPress={() => {
              void confirmDelete();
            }}
          />
          <Button
            variant="secondary"
            title={t("deleteCardConfirmNo")}
            onPress={dismiss}
          />
        </View>
      }
    >
      <Text style={[styles.message, { color: theme.textSecondary }]}>
        {t("deleteCardConfirmMessage")}
      </Text>
    </ActionSheetFrame>
  );
};

const styles = StyleSheet.create({
  message: {
    ...typography.body,
  },
  footerButtons: {
    gap: spacing.sm,
  },
});
