import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import {
  ArrowDownAZIcon,
  ClockIcon,
  EyeIcon,
  ListFilterIcon,
  PlusIcon,
  SettingsIcon,
  UsersIcon,
} from "lucide-react-native";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { DataLoadStatus } from "@/components/DataLoadStatus";
import { ScreenHeader } from "@/components/ScreenHeader";
import { ScreenShell } from "@/components/ScreenShell";
import { Select } from "@/components/Select";
import {
  CARD_CODE_FROM_CARDS_PARAM,
  CARD_CODE_FROM_CARDS_VALUE,
  Routes,
} from "@/constants/routes.constants";
import { I18nNamespace } from "@/i18n/i18n.constants";
import {
  AnalyticsEvents,
  trackAppEvent,
  useTrackDebouncedSearch,
  useTrackScreenView,
} from "@/lib/analytics";
import {
  type GetApiV1CardsResponse,
  getApiV1CardsOptions,
  getApiV1SharesIncomingInvitesOptions,
} from "@/lib/api-client";
import {
  CARD_SORT_OPTIONS,
  type CardListSort,
  useCardSort,
} from "@/lib/card-sort";
import { resolveCardHeadings } from "@/lib/cardHeadings";
import { getErrorMessage } from "@/lib/getErrorMessage";
import {
  loadCachedCards,
  saveCachedCards,
  useOfflineFallback,
} from "@/lib/offline-cache";
import { usePendingShareRedirect } from "@/lib/pending-share";
import { AppTitle } from "../components/AppTitle";
import { LoyaltyBrandLogo } from "../components/LoyaltyBrandLogo";
import { OfflineNotice } from "../components/OfflineNotice";
import { SearchBar } from "../components/SearchBar";
import { usePullToRefresh } from "../hooks/usePullToRefresh";
import { useThemedRefreshControl } from "../hooks/useThemedRefreshControl";
import { brandMark, icon, radius, spacing, typography } from "../theme/theme";
import { useTheme } from "../theme/useTheme";

const appIcon = require("../../assets/icon-transparent.png");

const SORT_LABEL_KEYS: Record<
  CardListSort,
  "sortAlphabetical" | "sortMostViewed" | "sortLastViewed"
> = {
  alphabetical: "sortAlphabetical",
  most_viewed: "sortMostViewed",
  last_viewed: "sortLastViewed",
} as const;

const SORT_ICONS = {
  alphabetical: ArrowDownAZIcon,
  most_viewed: EyeIcon,
  last_viewed: ClockIcon,
} as const;

function filterCards(
  list: GetApiV1CardsResponse,
  query: string,
): GetApiV1CardsResponse {
  const q = query.trim().toLowerCase();
  if (!q) {
    return list;
  }
  return list.filter((item) => {
    const label = (item.label ?? "").toLowerCase();
    const brand = (item.brand?.name ?? "").toLowerCase();
    const num = item.cardNumber.toLowerCase();
    return label.includes(q) || brand.includes(q) || num.includes(q);
  });
}

export const CardsScreen = () => {
  const { t } = useTranslation([I18nNamespace.Cards, I18nNamespace.Common]);
  const { theme } = useTheme();
  useTrackScreenView(Routes.CARDS, { title: "Cards List Screen" });
  usePendingShareRedirect();
  const [searchQuery, setSearchQuery] = useState("");
  const { sort, setSort, hydrated: cardSortHydrated } = useCardSort();

  const query = useQuery({
    ...getApiV1CardsOptions({
      query: { sort },
    }),
    enabled: cardSortHydrated,
    // While offline, keep retrying so the list refreshes once back online.
    refetchInterval: (q) => (q.state.status === "error" ? 15_000 : false),
    refetchIntervalInBackground: false,
  });
  const { error: queryError, isError, isPending, refetch } = query;
  // Invites to accept in the app, also when their email was not sent.
  const incomingInvites = useQuery(getApiV1SharesIncomingInvitesOptions());
  const hasIncomingInvites = (incomingInvites.data?.length ?? 0) > 0;

  const { data: cachedOrFresh, isOffline } = useOfflineFallback(
    query,
    {
      key: sort,
      load: () => loadCachedCards(sort),
      save: (value) => saveCachedCards(sort, value),
    },
    cardSortHydrated,
  );
  const cards = cachedOrFresh ?? [];

  const error = isError && !cachedOrFresh ? getErrorMessage(queryError) : null;
  const loaded = cachedOrFresh !== undefined || !isPending;

  const filteredCards = useMemo(
    () => filterCards(cards, searchQuery),
    [cards, searchQuery],
  );

  useTrackDebouncedSearch(
    AnalyticsEvents.CARDS_SEARCH,
    searchQuery,
    filteredCards.length,
  );

  const handleSortChange = useCallback(
    (nextSort: CardListSort) => {
      setSort(nextSort);
      void trackAppEvent(AnalyticsEvents.CARDS_SORT, { sort: nextSort });
    },
    [setSort],
  );

  const { refreshing, onRefresh } = usePullToRefresh(async () => {
    await Promise.all([refetch(), incomingInvites.refetch()]);
  });
  const refreshControl = useThemedRefreshControl(refreshing, onRefresh);

  const sortOptions = useMemo(
    () =>
      CARD_SORT_OPTIONS.map((option) => ({
        value: option,
        label: t(SORT_LABEL_KEYS[option]),
        icon: SORT_ICONS[option],
      })),
    [t],
  );

  let emptyTitle: string | null = null;
  let emptySubtitle: string | null = null;
  if (loaded && !error) {
    if (cards.length === 0) {
      emptyTitle = t("noCardsTitle");
      emptySubtitle = t("noCardsSubtitle");
    } else if (filteredCards.length === 0 && searchQuery.trim()) {
      emptyTitle = t("noMatchingTitle");
      emptySubtitle = t("noMatchingSubtitle");
    }
  }

  const listEmpty =
    emptyTitle && emptySubtitle ? (
      <View style={styles.emptyState}>
        <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
          {emptyTitle}
        </Text>
        <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
          {emptySubtitle}
        </Text>
      </View>
    ) : undefined;

  return (
    <ScreenShell edges={["top", "left", "right"]} style={styles.container}>
      <ScreenHeader
        style={styles.header}
        actions={
          <>
            <Pressable
              accessibilityLabel={t("addCardA11y")}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.headerButton,
                pressed && styles.headerButtonPressed,
              ]}
              onPress={() => router.push(Routes.SELECT_BRAND)}
            >
              <PlusIcon color={theme.textPrimary} size={icon.md} />
            </Pressable>
            <Pressable
              accessibilityLabel={t("openSettingsA11y")}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.headerButton,
                pressed && styles.headerButtonPressed,
              ]}
              onPress={() => router.push(Routes.SETTINGS)}
            >
              <SettingsIcon color={theme.textPrimary} size={icon.md} />
            </Pressable>
          </>
        }
      >
        <View style={styles.headerMain}>
          <Image
            accessibilityLabel={t("appLogo", { ns: I18nNamespace.Common })}
            source={appIcon}
            style={styles.logo}
          />
          <View style={styles.titleWrap}>
            <AppTitle align="left" />
          </View>
        </View>
      </ScreenHeader>

      <View style={styles.searchRow}>
        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder={t("searchPlaceholder")}
          style={styles.searchBar}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Select
          value={sort}
          onValueChange={handleSortChange}
          options={sortOptions}
          accessibilityLabel={t("sortLabel")}
          menuMinWidth={200}
          renderTrigger={({
            open: sortOpen,
            onPress,
            disabled,
            accessibilityLabel: sortA11yLabel,
            selectedLabel,
          }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={sortA11yLabel}
              accessibilityState={{ disabled, expanded: sortOpen }}
              accessibilityValue={{ text: selectedLabel }}
              disabled={disabled}
              hitSlop={8}
              onPress={onPress}
              style={({ pressed }) => [
                pressed && !disabled && styles.sortButtonPressed,
              ]}
            >
              <ListFilterIcon color={theme.textPrimary} size={icon.md} />
            </Pressable>
          )}
        />
      </View>

      {isOffline ? <OfflineNotice /> : null}

      {hasIncomingInvites ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push(Routes.SHARING)}
          style={({ pressed }) => [
            styles.inviteNotice,
            { borderColor: theme.border, backgroundColor: theme.surface },
            pressed && styles.headerButtonPressed,
          ]}
          testID="incoming-invites-notice"
        >
          <UsersIcon color={theme.primary} size={icon.md} />
          <Text style={[styles.inviteNoticeText, { color: theme.textPrimary }]}>
            {t("incomingInvitesNotice")}
          </Text>
        </Pressable>
      ) : null}

      <DataLoadStatus error={error} loaded={loaded} loadingLabel={t("loading")}>
        <FlatList
          testID="cards-list"
          data={filteredCards}
          keyExtractor={(item) => item.id}
          numColumns={2}
          showsVerticalScrollIndicator={false}
          columnWrapperStyle={styles.columnWrapper}
          contentContainerStyle={
            filteredCards.length === 0
              ? styles.listContentEmpty
              : styles.listContent
          }
          ListEmptyComponent={listEmpty}
          refreshControl={refreshControl}
          renderItem={({ item }) => {
            const cardBackgroundColor =
              item.brand?.backgroundColor ?? theme.cardFallback;
            const brandName = item.brand?.name ?? "";
            const label = item.label ?? "";
            const { title, subtitle } = resolveCardHeadings(brandName, label);
            const markBrand =
              brandName.trim() || label.trim() || item.cardNumber;
            const headingA11y = subtitle ? `${title}, ${subtitle}` : title;
            const cardA11yLabel = item.sharedBy
              ? t("sharedCardA11y", {
                  title: headingA11y,
                  email: item.sharedBy,
                })
              : headingA11y;

            return (
              <View style={styles.card}>
                <View
                  style={[styles.cardTile, { height: brandMark.heightList }]}
                >
                  <LoyaltyBrandLogo
                    brand={markBrand}
                    accessibilityLabel={cardA11yLabel}
                    logo={item.brand?.logoUrl}
                    backgroundColor={cardBackgroundColor}
                    height={brandMark.heightList}
                    onPress={() =>
                      router.push({
                        pathname: Routes.CARD_CODE,
                        params: {
                          id: item.id,
                          cardNumber: item.cardNumber,
                          view: item.view ?? "1D",
                          title,
                          brandName,
                          label,
                          createdAt: item.createdAt,
                          logoUrl: item.brand?.logoUrl ?? "",
                          backgroundColor: cardBackgroundColor,
                          sharedBy: item.sharedBy ?? "",
                          [CARD_CODE_FROM_CARDS_PARAM]:
                            CARD_CODE_FROM_CARDS_VALUE,
                        },
                      })
                    }
                  />
                  {item.sharedBy ? (
                    <View
                      pointerEvents="none"
                      style={[
                        styles.sharedBadge,
                        { backgroundColor: theme.surface },
                      ]}
                    >
                      <UsersIcon color={theme.textPrimary} size={icon.sm} />
                    </View>
                  ) : null}
                  {subtitle ? (
                    <View
                      pointerEvents="none"
                      style={[
                        styles.labelBar,
                        {
                          backgroundColor: theme.surface,
                          borderColor: theme.border,
                        },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.labelBarText,
                          { color: theme.textPrimary },
                        ]}
                      >
                        {subtitle}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>
            );
          }}
        />
      </DataLoadStatus>
    </ScreenShell>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingBottom: spacing.md,
  },
  listContent: {
    paddingBottom: spacing.xl,
    gap: spacing.sm,
  },
  listContentEmpty: {
    flexGrow: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.md,
  },
  headerMain: {
    flexDirection: "row",
    alignItems: "center",
  },
  headerButton: {
    height: 56,
    minWidth: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  headerButtonPressed: {
    opacity: 0.55,
  },
  logo: {
    width: 56,
    height: 56,
    borderRadius: radius.md,
  },
  titleWrap: {
    height: 56,
    justifyContent: "center",
  },
  inviteNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
  },
  inviteNoticeText: {
    ...typography.body,
    flex: 1,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  searchBar: {
    flex: 1,
    marginBottom: 0,
  },
  sortButtonPressed: {
    opacity: 0.85,
  },
  columnWrapper: {
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  card: {
    flex: 0.5,
  },
  cardTile: {
    position: "relative",
    width: "100%",
    overflow: "hidden",
    borderRadius: radius.sm,
  },
  sharedBadge: {
    position: "absolute",
    top: spacing.xs,
    right: spacing.xs,
    padding: spacing.xs,
    borderRadius: radius.sm,
  },
  labelBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderBottomLeftRadius: radius.sm,
    borderBottomRightRadius: radius.sm,
    borderCurve: "continuous",
  },
  labelBarText: {
    ...typography.caption,
    fontWeight: typography.bodySemibold.fontWeight,
    textAlign: "center",
  },
  emptyState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
    gap: 8,
  },
  emptyTitle: {
    ...typography.heading,
    textAlign: "center",
  },
  emptySubtitle: {
    ...typography.subtitle,
    textAlign: "center",
    lineHeight: 22,
  },
});
