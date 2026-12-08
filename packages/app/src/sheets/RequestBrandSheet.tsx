import { useMutation } from "@tanstack/react-query";
import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";
import { useSheetPayload, useSheetRef } from "react-native-actions-sheet";

import { Button } from "@/components/Button";
import { Form } from "@/components/Form";
import { FormGroup } from "@/components/FormGroup";
import { TextField } from "@/components/TextField";
import { Routes } from "@/constants/routes.constants";
import { I18nNamespace } from "@/i18n/i18n.constants";
import { getUrlHost, trackBrandRequestSubmitted } from "@/lib/analytics";
import {
  type PostApiV1BrandRequestsResponse,
  postApiV1BrandRequestsMutation,
} from "@/lib/api-client";
import { getErrorMessage } from "@/lib/getErrorMessage";
import { spacing, typography } from "@/theme/theme";
import { useTheme } from "@/theme/useTheme";

import { ActionSheetFrame } from "./ActionSheetFrame";
import { SheetIds } from "./sheetIds";

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export const RequestBrandSheet = () => {
  const { t } = useTranslation(I18nNamespace.Brands);
  const { theme } = useTheme();
  const sheetRef = useSheetRef(SheetIds.REQUEST_BRAND);
  const payload = useSheetPayload(SheetIds.REQUEST_BRAND);
  const initialName = payload?.requestedName ?? "";

  const [requestedName, setRequestedName] = useState(initialName);
  const [url, setUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedRequest, setSubmittedRequest] =
    useState<PostApiV1BrandRequestsResponse | null>(null);

  const { mutateAsync: submitRequest, isPending } = useMutation({
    ...postApiV1BrandRequestsMutation(),
  });

  const trimmedName = requestedName.trim();
  const trimmedUrl = url.trim();
  const trimmedNotes = notes.trim();
  const canSubmit =
    trimmedName.length >= 2 &&
    isValidHttpUrl(trimmedUrl) &&
    !isPending &&
    submittedRequest === null;

  const submitBrandRequest = useCallback(async () => {
    if (!canSubmit) {
      return;
    }

    setSubmitError(null);

    try {
      const response = await submitRequest({
        body: {
          requestedName: trimmedName,
          url: trimmedUrl,
          notes: trimmedNotes.length > 0 ? trimmedNotes : null,
        },
      });

      trackBrandRequestSubmitted({
        request_id: response.id,
        requested_name: response.requestedName,
        url_host: getUrlHost(response.url),
        has_notes: Boolean(response.notes),
        source: "empty_search",
      });

      setSubmittedRequest(response);
    } catch (err) {
      setSubmitError(getErrorMessage(err));
    }
  }, [canSubmit, submitRequest, trimmedName, trimmedNotes, trimmedUrl]);

  const openLinkedCustomCardScan = useCallback(() => {
    if (!submittedRequest) {
      return;
    }

    sheetRef.current?.hide();
    router.push({
      pathname: Routes.SCAN,
      params: {
        customCard: "1",
        brandRequestId: submittedRequest.id,
        suggestedLabel: submittedRequest.requestedName,
      },
    });
  }, [sheetRef, submittedRequest]);

  const sheetTitle = useMemo(() => {
    if (submittedRequest) {
      return t("requestBrandSuccessTitle");
    }
    return t("requestBrandTitle");
  }, [submittedRequest, t]);

  return (
    <ActionSheetFrame
      title={sheetTitle}
      closeAccessibilityLabel={t("closeRequestBrandSheetA11y")}
      footer={
        submittedRequest ? (
          <View style={styles.footer}>
            <Button
              title={t("requestBrandAddCustomCard")}
              onPress={openLinkedCustomCardScan}
            />
            <Button
              variant="secondary"
              title={t("requestBrandDone")}
              onPress={() => {
                sheetRef.current?.hide();
              }}
            />
          </View>
        ) : (
          <View style={styles.footer}>
            {submitError ? (
              <Text style={[styles.submitError, { color: theme.error }]}>
                {submitError}
              </Text>
            ) : null}
            <Button
              title={
                isPending
                  ? t("requestBrandSubmitting")
                  : t("requestBrandSubmit")
              }
              onPress={() => {
                void submitBrandRequest();
              }}
              disabled={!canSubmit}
            />
          </View>
        )
      }
    >
      {submittedRequest ? (
        <Text style={[styles.successMessage, { color: theme.textSecondary }]}>
          {t("requestBrandSuccessMessage")}
        </Text>
      ) : (
        <Form>
          <FormGroup label={t("requestBrandNameLabel")}>
            <TextField
              accessibilityLabel={t("requestBrandNameLabel")}
              value={requestedName}
              onChangeText={setRequestedName}
              placeholder={t("requestBrandNameLabel")}
              autoCapitalize="words"
              autoCorrect={false}
              editable={!isPending}
            />
          </FormGroup>

          <FormGroup label={t("requestBrandUrlLabel")}>
            <TextField
              accessibilityLabel={t("requestBrandUrlLabel")}
              value={url}
              onChangeText={setUrl}
              placeholder={t("requestBrandUrlPlaceholder")}
              keyboardType="url"
              autoCapitalize="none"
              autoCorrect={false}
              editable={!isPending}
            />
          </FormGroup>

          <FormGroup label={t("requestBrandNotesLabel")}>
            <TextField
              accessibilityLabel={t("requestBrandNotesLabel")}
              value={notes}
              onChangeText={setNotes}
              placeholder={t("requestBrandNotesPlaceholder")}
              multiline
              editable={!isPending}
              style={styles.notesInput}
            />
          </FormGroup>
        </Form>
      )}
    </ActionSheetFrame>
  );
};

const styles = StyleSheet.create({
  notesInput: {
    minHeight: 88,
    textAlignVertical: "top",
  },
  submitError: {
    ...typography.caption,
    textAlign: "center",
  },
  successMessage: {
    ...typography.body,
  },
  footer: {
    gap: spacing.sm,
  },
});
