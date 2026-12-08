import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, StyleSheet, View } from "react-native";
import { useSheetPayload, useSheetRef } from "react-native-actions-sheet";

import { Button } from "@/components/Button";
import { CardCodeViewToggle } from "@/components/CardCodeViewToggle";
import { Form } from "@/components/Form";
import { FormGroup } from "@/components/FormGroup";
import { TextField } from "@/components/TextField";
import { I18nNamespace } from "@/i18n/i18n.constants";
import { AnalyticsEvents, trackAppEvent } from "@/lib/analytics";
import {
  type GetApiV1CardsResponse,
  getApiV1CardsQueryKey,
  patchApiV1CardsByIdMutation,
} from "@/lib/api-client";
import type { CardView } from "@/lib/cardView";
import { getErrorMessage } from "@/lib/getErrorMessage";

import { ActionSheetFrame } from "./ActionSheetFrame";
import { SheetIds } from "./sheetIds";

export const EditCardSheet = () => {
  const { t } = useTranslation(I18nNamespace.Cards);
  const sheetRef = useSheetRef(SheetIds.EDIT_CARD);
  const payload = useSheetPayload(SheetIds.EDIT_CARD);
  const cardId = payload?.cardId ?? "";
  const label = payload?.label ?? "";
  const defaultView = payload?.defaultView ?? "1D";
  const brandName = payload?.brandName ?? "";
  const activeSegmentColor = payload?.activeSegmentColor;
  const hasBrand = Boolean(brandName.trim());
  const queryClient = useQueryClient();

  const labelFieldLabel = hasBrand
    ? t("cardNicknameLabel")
    : t("cardLabelLabel");

  const [editLabel, setEditLabel] = useState(label);
  const [editView, setEditView] = useState<CardView>(defaultView);

  const { mutateAsync: updateCard, isPending: isSaving } = useMutation({
    ...patchApiV1CardsByIdMutation(),
    onSuccess: (updated) => {
      // Show the change at once on every screen that reads the card list.
      queryClient.setQueriesData<GetApiV1CardsResponse>(
        { queryKey: getApiV1CardsQueryKey() },
        (cards) =>
          cards?.map((card) =>
            card.id === updated.id ? { ...card, ...updated } : card,
          ),
      );
      void queryClient.invalidateQueries({ queryKey: getApiV1CardsQueryKey() });
    },
  });

  const toggleEditView = useCallback(() => {
    setEditView((current) => (current === "1D" ? "2D" : "1D"));
  }, []);

  const onSave = useCallback(async () => {
    if (!cardId || isSaving) {
      return;
    }

    try {
      await updateCard({
        path: { id: cardId },
        body: {
          label: editLabel.trim() || null,
          view: editView,
        },
      });
      void trackAppEvent(AnalyticsEvents.CARD_EDIT, {
        card_id: cardId,
        has_brand: hasBrand,
        view: editView,
      });
      sheetRef.current?.hide();
    } catch (err) {
      Alert.alert(t("saveCardErrorTitle"), getErrorMessage(err));
    }
  }, [
    cardId,
    editLabel,
    editView,
    isSaving,
    sheetRef,
    t,
    updateCard,
    hasBrand,
  ]);

  return (
    <ActionSheetFrame
      title={t("editCardSheetTitle")}
      closeAccessibilityLabel={t("closeEditCardSheetA11y")}
      footer={
        <Button
          title={isSaving ? t("savingCard") : t("saveCard")}
          onPress={() => {
            void onSave();
          }}
          disabled={!cardId || isSaving}
        />
      }
    >
      <Form>
        <FormGroup label={labelFieldLabel}>
          <TextField
            accessibilityLabel={labelFieldLabel}
            value={editLabel}
            onChangeText={setEditLabel}
            placeholder={labelFieldLabel}
            autoCapitalize="words"
            autoCorrect={false}
            editable={!isSaving}
          />
        </FormGroup>

        <FormGroup label={t("defaultViewLabel")}>
          <View style={styles.viewToggle}>
            <CardCodeViewToggle
              view={editView}
              activeSegmentColor={activeSegmentColor}
              onToggle={toggleEditView}
            />
          </View>
        </FormGroup>
      </Form>
    </ActionSheetFrame>
  );
};

const styles = StyleSheet.create({
  viewToggle: {
    alignSelf: "stretch",
  },
});
