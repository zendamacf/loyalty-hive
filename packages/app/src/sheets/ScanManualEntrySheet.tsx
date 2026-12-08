import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";
import { useSheetPayload, useSheetRef } from "react-native-actions-sheet";

import { Button } from "@/components/Button";
import { Form } from "@/components/Form";
import { FormGroup } from "@/components/FormGroup";
import { TextField } from "@/components/TextField";
import { useCreateCard } from "@/hooks/useCreateCard";
import { I18nNamespace } from "@/i18n/i18n.constants";
import type { CardView } from "@/lib/cardView";
import { spacing, typography } from "@/theme/theme";
import { useTheme } from "@/theme/useTheme";

import { ActionSheetFrame } from "./ActionSheetFrame";
import { SheetIds } from "./sheetIds";

export const ScanManualEntrySheet = () => {
  const { t } = useTranslation(I18nNamespace.Scan);
  const { theme } = useTheme();
  const sheetRef = useSheetRef(SheetIds.SCAN_MANUAL_ENTRY);
  const payload = useSheetPayload(SheetIds.SCAN_MANUAL_ENTRY);
  const selectedBrandName = payload?.brandName ?? null;
  const selectedBrandId = payload?.brandId ?? null;
  const brandRequestId = payload?.brandRequestId ?? null;
  const suggestedLabel = payload?.suggestedLabel ?? "";
  const isCustomCard = payload?.isCustomCard ?? false;
  const initialCardNumber = payload?.initialCardNumber ?? "";
  const cardView: CardView | null = payload?.cardView ?? null;

  const [cardNumber, setCardNumber] = useState(initialCardNumber);
  const [customLabel, setCustomLabel] = useState(
    isCustomCard ? suggestedLabel : "",
  );
  const { createCard, isSaving, saveError } = useCreateCard("manual");

  const sheetTitle = useMemo(() => {
    if (selectedBrandId && selectedBrandName) {
      return selectedBrandName;
    }
    return t("enterManually");
  }, [selectedBrandId, selectedBrandName, t]);

  const trimmedCardNumber = cardNumber.trim();
  const trimmedCustomLabel = customLabel.trim();
  const canSubmit =
    trimmedCardNumber.length > 0 &&
    (!isCustomCard || trimmedCustomLabel.length > 0) &&
    !isSaving;

  const submitCardNumber = useCallback(async () => {
    if (!canSubmit) {
      return;
    }
    const saved = await createCard(
      {
        cardNumber: trimmedCardNumber,
        label: isCustomCard ? trimmedCustomLabel : null,
        brandId: selectedBrandId,
        brandRequestId: isCustomCard ? brandRequestId : null,
        view: cardView,
      },
      isCustomCard,
    );
    if (saved) sheetRef.current?.hide();
  }, [
    brandRequestId,
    canSubmit,
    cardView,
    createCard,
    isCustomCard,
    selectedBrandId,
    sheetRef,
    trimmedCardNumber,
    trimmedCustomLabel,
  ]);

  return (
    <ActionSheetFrame
      title={sheetTitle}
      closeAccessibilityLabel={t("closeScanManualEntrySheetA11y")}
      footer={
        <View style={styles.footer}>
          {saveError ? (
            <Text style={[styles.saveError, { color: theme.error }]}>
              {saveError}
            </Text>
          ) : null}
          <Button
            title={isSaving ? t("savingCard") : t("addCard")}
            onPress={() => {
              void submitCardNumber();
            }}
            disabled={!canSubmit}
          />
        </View>
      }
    >
      <Form>
        {isCustomCard ? (
          <FormGroup label={t("customCardLabel")}>
            <TextField
              accessibilityLabel={t("customCardLabel")}
              value={customLabel}
              onChangeText={setCustomLabel}
              placeholder={t("customCardLabel")}
              autoCapitalize="words"
              autoCorrect={false}
              editable={!isSaving}
            />
          </FormGroup>
        ) : null}

        <FormGroup label={t("cardNumber")} hint={t("manualEntryHelp")}>
          <TextField
            accessibilityLabel={t("cardNumber")}
            value={cardNumber}
            onChangeText={setCardNumber}
            placeholder={t("cardNumber")}
            keyboardType="number-pad"
            autoCapitalize="none"
            autoCorrect={false}
            editable={!isSaving}
          />
        </FormGroup>
      </Form>
    </ActionSheetFrame>
  );
};

const styles = StyleSheet.create({
  saveError: {
    ...typography.caption,
    textAlign: "center",
  },
  footer: {
    gap: spacing.sm,
  },
});
