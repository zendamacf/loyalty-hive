import type { ComponentRef, Ref } from "react";
import { StyleSheet, TextInput, type TextInputProps } from "react-native";

import { radius, spacing, typography } from "@/theme/theme";
import { useTheme } from "@/theme/useTheme";

export type TextFieldProps = TextInputProps & {
  ref?: Ref<ComponentRef<typeof TextInput>>;
};

/** A themed single-line or multiline text input. `style` overrides the defaults. */
export const TextField = ({ style, ...props }: TextFieldProps) => {
  const { theme } = useTheme();

  return (
    <TextInput
      placeholderTextColor={theme.textSecondary}
      {...props}
      style={[
        styles.input,
        {
          backgroundColor: theme.surface,
          borderColor: theme.border,
          color: theme.textPrimary,
        },
        style,
      ]}
    />
  );
};

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    ...typography.body,
  },
});
