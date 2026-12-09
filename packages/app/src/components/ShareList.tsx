import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { FormGroup } from "@/components/FormGroup";
import { radius, spacing, typography } from "@/theme/theme";
import { useTheme } from "@/theme/useTheme";

export type ShareListRow = {
  id: string;
  email: string;
  /** Second line, for example what is shared or the invite status. */
  detail: string;
  actions?: ReactNode;
};

type ShareListProps = {
  label: string;
  rows: ShareListRow[];
  /** Shown when there are no rows. Leave out to show only the label. */
  emptyText?: string;
};

/** A labelled list of shares: email, a detail line, and optional actions. */
export const ShareList = ({ label, rows, emptyText }: ShareListProps) => {
  const { theme } = useTheme();

  return (
    <FormGroup label={label}>
      {rows.length === 0 ? (
        emptyText ? (
          <Text style={[typography.body, { color: theme.textSecondary }]}>
            {emptyText}
          </Text>
        ) : null
      ) : (
        <View
          style={[
            styles.list,
            { borderColor: theme.border, backgroundColor: theme.surface },
          ]}
        >
          {rows.map((row, index) => (
            <View
              key={row.id}
              style={[
                styles.row,
                index > 0 && [
                  styles.rowDivider,
                  { borderTopColor: theme.border },
                ],
              ]}
            >
              <View style={styles.rowText}>
                <Text
                  numberOfLines={1}
                  style={[typography.body, { color: theme.textPrimary }]}
                >
                  {row.email}
                </Text>
                <Text
                  style={[typography.caption, { color: theme.textSecondary }]}
                >
                  {row.detail}
                </Text>
              </View>
              {row.actions ? (
                <View style={styles.rowActions}>{row.actions}</View>
              ) : null}
            </View>
          ))}
        </View>
      )}
    </FormGroup>
  );
};

const styles = StyleSheet.create({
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
});
