import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";

import { CardCodeDisplay } from "@/components/CardCodeDisplay";
import { CardManageSection } from "@/components/CardManageSection";
import { CloseButton } from "@/components/CloseButton";
import { DataLoadStatus } from "@/components/DataLoadStatus";
import { ScreenHeader } from "@/components/ScreenHeader";
import { ScreenShell } from "@/components/ScreenShell";
import {
  CARD_CODE_FROM_CARDS_PARAM,
  CARD_CODE_FROM_CARDS_VALUE,
  Routes,
} from "@/constants/routes.constants";
import { useCards } from "@/hooks/useCards";
import { useMaxBrightness } from "@/hooks/useMaxBrightness";
import { I18nNamespace } from "@/i18n/i18n.constants";
import {
  AnalyticsEvents,
  trackAppEvent,
  useTrackScreenView,
} from "@/lib/analytics";
import {
  getApiV1CardsQueryKey,
  postApiV1CardsByIdViewMutation,
} from "@/lib/api-client";
import { resolveCardHeadings } from "@/lib/cardHeadings";
import { resolveCardView } from "@/lib/cardView";
import { getErrorMessage } from "@/lib/getErrorMessage";
import {
  showCardDetailsSheet,
  showDeleteCardSheet,
  showEditCardSheet,
  showShareCardSheet,
} from "@/sheets";
import { spacing, typography } from "@/theme/theme";
import { useTheme } from "@/theme/useTheme";

export const CardCodeScreen = () => {
  const { t } = useTranslation(I18nNamespace.Cards);
  const { theme } = useTheme();
  useTrackScreenView(Routes.CARD_CODE, { title: "Card Code Screen" });
  const params = useLocalSearchParams<{
    id?: string;
    [CARD_CODE_FROM_CARDS_PARAM]?: string;
  }>();

  const queryClient = useQueryClient();
  const cardId = typeof params.id === "string" ? params.id : "";
  const fromCards =
    params[CARD_CODE_FROM_CARDS_PARAM] === CARD_CODE_FROM_CARDS_VALUE;
  const { cards, query } = useCards();
  const card = cards?.find((item) => item.id === cardId);

  const cardNumber = card?.cardNumber ?? "";
  const brandName = card?.brand?.name ?? "";
  const label = card?.label ?? "";
  const displayView = resolveCardView(card?.view ?? undefined);
  const brandBackgroundColor = card?.brand?.backgroundColor ?? undefined;
  const sharedBy = card?.sharedBy ?? "";

  const { title: displayName, subtitle } = useMemo(
    () => resolveCardHeadings(brandName, label),
    [brandName, label],
  );

  const { mutate: logCardView } = useMutation({
    ...postApiV1CardsByIdViewMutation(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: getApiV1CardsQueryKey() });
    },
  });

  useMaxBrightness();

  // Once per card: later edits and list refreshes are not new views.
  const trackedCardIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!card || trackedCardIdRef.current === card.id) {
      return;
    }
    trackedCardIdRef.current = card.id;
    void trackAppEvent(AnalyticsEvents.CARD_VIEW_CODE, {
      card_id: card.id,
      view: resolveCardView(card.view ?? undefined),
      has_brand: Boolean(card.brand?.name.trim()),
      from_cards: fromCards,
    });
    if (fromCards) {
      logCardView({ path: { id: card.id } });
    }
  }, [card, fromCards, logCardView]);

  if (!card) {
    return (
      <ScreenShell>
        <ScreenHeader title="" actions={<CloseButton />} />
        <ScreenShell.Body>
          <DataLoadStatus
            error={query.isError ? getErrorMessage(query.error) : null}
            loaded={!query.isPending}
            loadingLabel={t("loading")}
          >
            <Text style={[styles.notFound, { color: theme.textSecondary }]}>
              {t("cardNotFound")}
            </Text>
          </DataLoadStatus>
        </ScreenShell.Body>
      </ScreenShell>
    );
  }

  const onDetailsPress = () => {
    void trackAppEvent(AnalyticsEvents.CARD_VIEW_DETAILS, {
      card_id: cardId,
    });
    void showCardDetailsSheet({ cardNumber, createdAt: card.createdAt });
  };

  const manageSection = sharedBy ? (
    <View style={styles.sharedFooter}>
      <Text style={[styles.sharedBy, { color: theme.textSecondary }]}>
        {t("sharedByLabel", { email: sharedBy })}
      </Text>
      <CardManageSection onDetailsPress={onDetailsPress} disabled={!cardId} />
    </View>
  ) : (
    <CardManageSection
      onDetailsPress={onDetailsPress}
      onEditPress={() => {
        void showEditCardSheet({
          cardId,
          label,
          defaultView: displayView,
          brandName,
          activeSegmentColor: brandBackgroundColor,
        });
      }}
      onSharePress={() => {
        void showShareCardSheet({ cardId });
      }}
      onDeletePress={() => {
        void showDeleteCardSheet({ cardId });
      }}
      disabled={!cardId}
    />
  );

  return (
    <ScreenShell footer={<View style={styles.footer}>{manageSection}</View>}>
      <ScreenHeader
        title={displayName}
        subtitle={subtitle}
        subtitlePlacement="withTitle"
        actions={<CloseButton />}
      />

      <ScreenShell.Body>
        <View style={styles.codeColumn}>
          <CardCodeDisplay
            cardNumber={cardNumber}
            view={displayView}
            borderColor={theme.border}
            brand={displayName}
            logoUrl={card.brand?.logoUrl ?? ""}
            backgroundColor={brandBackgroundColor ?? theme.cardFallback}
          />
        </View>
      </ScreenShell.Body>
    </ScreenShell>
  );
};

const styles = StyleSheet.create({
  codeColumn: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 320,
  },
  footer: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 320,
  },
  sharedFooter: {
    gap: spacing.sm,
  },
  sharedBy: {
    ...typography.caption,
    textAlign: "center",
  },
  notFound: {
    ...typography.body,
    textAlign: "center",
  },
});
