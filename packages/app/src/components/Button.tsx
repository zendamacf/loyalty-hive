import { StyleSheet, Text, TouchableOpacity } from "react-native";
import { radius, spacing, typography } from "../theme/theme";
import type { Theme } from "../theme/types";
import { useTheme } from "../theme/useTheme";

export type ButtonVariant = "primary" | "secondary" | "destructive";

type ButtonProps = {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: ButtonVariant;
  accessibilityLabel?: string;
  testID?: string;
};

const variantColors = (theme: Theme, variant: ButtonVariant) => {
  switch (variant) {
    case "secondary":
      return {
        button: { borderWidth: 1, borderColor: theme.border },
        text: theme.textPrimary,
      };
    case "destructive":
      return { button: { backgroundColor: theme.error }, text: theme.onError };
    default:
      return {
        button: { backgroundColor: theme.primary },
        text: theme.onPrimary,
      };
  }
};

export const Button = ({
  title,
  onPress,
  disabled = false,
  variant = "primary",
  accessibilityLabel,
  testID = "button",
}: ButtonProps) => {
  const { theme } = useTheme();
  const colors = variantColors(theme, variant);

  return (
    <TouchableOpacity
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      style={[styles.button, colors.button, disabled && styles.buttonDisabled]}
      testID={testID}
      onPress={onPress}
    >
      <Text style={[styles.text, { color: colors.text }]}>{title}</Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    height: 48,
    borderRadius: radius.md,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: spacing.md,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  text: {
    ...typography.bodySemibold,
  },
});
