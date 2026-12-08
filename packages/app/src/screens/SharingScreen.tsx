import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/Button";
import { CloseButton } from "@/components/CloseButton";
import { DataLoadStatus } from "@/components/DataLoadStatus";
import { FormGroup } from "@/components/FormGroup";
import { ScreenHeader } from "@/components/ScreenHeader";
import { ScreenShell } from "@/components/ScreenShell";
import { Routes } from "@/constants/routes.constants";
import { I18nNamespace } from "@/i18n/i18n.constants";
import {
  AnalyticsEvents,
  trackAppEvent,
  useTrackScreenView,
} from "@/lib/analytics";
import {
  deleteApiV1SharesById,
  deleteApiV1SharesInvitesById,
  getApiV1CardsOptions,
  getApiV1CardsQueryKey,
  getApiV1SharesIncomingInvitesOptions,
  getApiV1SharesIncomingInvitesQueryKey,
  getApiV1SharesIncomingOptions,
  getApiV1SharesIncomingQueryKey,
  getApiV1SharesOutgoingOptions,
  getApiV1SharesOutgoingQueryKey,
  postApiV1SharesInvitesByIdAccept,
  postApiV1SharesInvitesByIdDecline,
} from "@/lib/api-client";
import { resolveCardHeadings } from "@/lib/cardHeadings";
import { getErrorMessage } from "@/lib/getErrorMessage";
import { showShareCardSheet } from "@/sheets";
import { radius, spacing, typography } from "@/theme/theme";
import { useTheme } from "@/theme/useTheme";

type RowAction = {
  label: string;
  /** Destructive actions ask first. */
  confirm?: { title: string; message: string };
  run: () => Promise<unknown>;
};

type Row = {
  id: string;
  email: string;
  what: string;
  actions: RowAction[];
};

const RowActionButton = ({
  action,
  email,
}: {
  action: RowAction;
  email: string;
}) => {
  const { t } = useTranslation(I18nNamespace.Sharing);
  const { theme } = useTheme();

  const [running, setRunning] = useState(false);

  const run = () => {
    setRunning(true);
    action
      .run()
      .catch((err: unknown) => {
        Alert.alert(t("actionErrorTitle"), getErrorMessage(err));
      })
      .finally(() => setRunning(false));
  };

  const onPress = () => {
    const { confirm } = action;
    if (!confirm) {
      run();
      return;
    }
    Alert.alert(confirm.title, confirm.message, [
      { text: t("keep"), style: "cancel" },
      { text: action.label, style: "destructive", onPress: run },
    ]);
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${action.label}, ${email}`}
      accessibilityState={{ disabled: running }}
      disabled={running}
      onPress={onPress}
    >
      <Text
        style={[
          typography.bodySemibold,
          { color: action.confirm ? theme.error : theme.primary },
        ]}
      >
        {action.label}
      </Text>
    </Pressable>
  );
};

const ShareRow = ({ row, showDivider }: { row: Row; showDivider: boolean }) => {
  const { theme } = useTheme();

  return (
    <View
      style={[
        styles.row,
        showDivider && [styles.rowDivider, { borderTopColor: theme.border }],
      ]}
    >
      <View style={styles.rowText}>
        <Text
          numberOfLines={1}
          style={[typography.body, { color: theme.textPrimary }]}
        >
          {row.email}
        </Text>
        <Text style={[typography.caption, { color: theme.textSecondary }]}>
          {row.what}
        </Text>
      </View>
      <View style={styles.rowActions}>
        {row.actions.map((action) => (
          <RowActionButton
            key={action.label}
            action={action}
            email={row.email}
          />
        ))}
      </View>
    </View>
  );
};

const Section = ({
  label,
  rows,
  emptyText,
}: {
  label: string;
  rows: Row[];
  emptyText: string;
}) => {
  const { theme } = useTheme();
  return (
    <FormGroup label={label}>
      {rows.length === 0 ? (
        <Text style={[typography.body, { color: theme.textSecondary }]}>
          {emptyText}
        </Text>
      ) : (
        <View
          style={[
            styles.list,
            { borderColor: theme.border, backgroundColor: theme.surface },
          ]}
        >
          {rows.map((row, index) => (
            <ShareRow key={row.id} row={row} showDivider={index > 0} />
          ))}
        </View>
      )}
    </FormGroup>
  );
};

export const SharingScreen = () => {
  const { t } = useTranslation(I18nNamespace.Sharing);
  useTrackScreenView(Routes.SHARING, { title: "Sharing Screen" });
  const queryClient = useQueryClient();

  const outgoing = useQuery(getApiV1SharesOutgoingOptions());
  const incoming = useQuery(getApiV1SharesIncomingOptions());
  const incomingInvites = useQuery(getApiV1SharesIncomingInvitesOptions());
  // Card names for card shares. Shared and owned cards are both in this list.
  const cards = useQuery(getApiV1CardsOptions());

  /** "All cards", or the card name. */
  const what = ({
    scope,
    cardId,
  }: {
    scope: string;
    cardId: string | null;
  }) => {
    if (scope === "account") return t("allCards");
    const card = cards.data?.find((c) => c.id === cardId);
    if (!card) return t("oneCard");
    return resolveCardHeadings(card.brand?.name ?? "", card.label ?? "").title;
  };

  const refresh = () =>
    Promise.all(
      [
        getApiV1SharesOutgoingQueryKey(),
        getApiV1SharesIncomingQueryKey(),
        getApiV1SharesIncomingInvitesQueryKey(),
        getApiV1CardsQueryKey(),
      ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );

  const stopShare = async (id: string, role: "owner" | "recipient") => {
    await deleteApiV1SharesById({ path: { id }, throwOnError: true });
    void trackAppEvent(AnalyticsEvents.SHARE_STOP, { role });
    await refresh();
  };

  const cancelInvite = async (id: string) => {
    await deleteApiV1SharesInvitesById({ path: { id }, throwOnError: true });
    void trackAppEvent(AnalyticsEvents.SHARE_INVITE_CANCEL);
    await refresh();
  };

  const acceptInvite = async (id: string, scope: string) => {
    await postApiV1SharesInvitesByIdAccept({
      path: { id },
      throwOnError: true,
    });
    void trackAppEvent(AnalyticsEvents.SHARE_ACCEPT, {
      scope,
      source: "in_app",
    });
    await refresh();
  };

  const declineInvite = async (id: string) => {
    await postApiV1SharesInvitesByIdDecline({
      path: { id },
      throwOnError: true,
    });
    void trackAppEvent(AnalyticsEvents.SHARE_INVITE_DECLINE);
    await refresh();
  };

  const invitesForYou: Row[] = (incomingInvites.data ?? []).map((invite) => ({
    id: invite.id,
    email: invite.email,
    what: what(invite),
    actions: [
      {
        label: t("decline"),
        confirm: {
          title: t("declineTitle"),
          message: t("declineMessage", { email: invite.email }),
        },
        run: () => declineInvite(invite.id),
      },
      {
        label: t("accept"),
        run: () => acceptInvite(invite.id, invite.scope),
      },
    ],
  }));

  const sharedByYou: Row[] = [
    ...(outgoing.data?.shares ?? []).map((share) => ({
      id: share.id,
      email: share.email,
      what: what(share),
      actions: [
        {
          label: t("stopSharing"),
          confirm: {
            title: t("stopSharingTitle"),
            message: t("stopSharingMessage", { email: share.email }),
          },
          run: () => stopShare(share.id, "owner"),
        },
      ],
    })),
    ...(outgoing.data?.invites ?? []).map((invite) => ({
      id: invite.id,
      email: invite.email,
      what: t("invitePending", { what: what(invite) }),
      actions: [
        {
          label: t("cancelInvite"),
          confirm: {
            title: t("cancelInviteTitle"),
            message: t("cancelInviteMessage", { email: invite.email }),
          },
          run: () => cancelInvite(invite.id),
        },
      ],
    })),
  ];

  const sharedWithYou: Row[] = (incoming.data ?? []).map((share) => ({
    id: share.id,
    email: share.email,
    what: what(share),
    actions: [
      {
        label: t("leave"),
        confirm: {
          title: t("leaveTitle"),
          message: t("leaveMessage", { email: share.email }),
        },
        run: () => stopShare(share.id, "recipient"),
      },
    ],
  }));

  const failed = outgoing.error ?? incoming.error ?? incomingInvites.error;

  return (
    <ScreenShell
      footer={
        <View style={styles.footer}>
          <Button
            title={t("shareAllCards")}
            onPress={() => void showShareCardSheet()}
          />
        </View>
      }
    >
      <ScreenShell.Body>
        <ScreenHeader title={t("title")} actions={<CloseButton />} embedded />
        <DataLoadStatus
          error={failed ? getErrorMessage(failed) : null}
          loaded={
            outgoing.isSuccess &&
            incoming.isSuccess &&
            incomingInvites.isSuccess
          }
          loadingLabel={t("loading")}
        >
          <View style={styles.sections}>
            {invitesForYou.length > 0 ? (
              <Section
                label={t("invitesForYou")}
                rows={invitesForYou}
                emptyText=""
              />
            ) : null}
            <Section
              label={t("sharedByYou")}
              rows={sharedByYou}
              emptyText={t("nothingSharedByYou")}
            />
            <Section
              label={t("sharedWithYou")}
              rows={sharedWithYou}
              emptyText={t("nothingSharedWithYou")}
            />
          </View>
        </DataLoadStatus>
      </ScreenShell.Body>
    </ScreenShell>
  );
};

const styles = StyleSheet.create({
  sections: {
    gap: spacing.lg,
  },
  list: {
    borderWidth: 1,
    borderRadius: radius.md,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 56,
  },
  rowDivider: {
    borderTopWidth: 1,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowActions: {
    flexDirection: "row",
    gap: spacing.md,
  },
  footer: {
    paddingTop: spacing.md,
  },
});
