import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { spacing, typography } from "@/theme/theme";
import { useTheme } from "@/theme/useTheme";
import { AppTitle } from "./AppTitle";

type AuthLayoutProps = {
  children: ReactNode;
  /** Centre the content horizontally too, for screens without inputs. */
  centered?: boolean;
};

/** The centred layout, with the app title on top, of the screens reached from email links. */
export const AuthLayout = ({ children, centered = false }: AuthLayoutProps) => {
  const { theme } = useTheme();

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.background }]}>
      <View style={[styles.container, centered && styles.centered]}>
        <AppTitle />
        {children}
      </View>
    </SafeAreaView>
  );
};

const AuthTitle = ({ children }: { children: ReactNode }) => {
  const { theme } = useTheme();
  return (
    <Text style={[styles.title, { color: theme.textPrimary }]}>{children}</Text>
  );
};

const AuthBody = ({
  children,
  tone = "secondary",
}: {
  children: ReactNode;
  tone?: "secondary" | "error";
}) => {
  const { theme } = useTheme();
  const color = tone === "error" ? theme.error : theme.textSecondary;
  return <Text style={[styles.body, { color }]}>{children}</Text>;
};

AuthLayout.Title = AuthTitle;
AuthLayout.Body = AuthBody;

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: {
    flex: 1,
    padding: spacing.lg,
    justifyContent: "center",
    gap: spacing.md,
  },
  centered: {
    alignItems: "center",
  },
  title: {
    ...typography.title,
    textAlign: "center",
  },
  body: {
    ...typography.body,
    textAlign: "center",
  },
});
