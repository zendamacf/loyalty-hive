import { EyeIcon, EyeOffIcon } from "lucide-react-native";
import { type ComponentRef, type Ref, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Pressable,
  StyleSheet,
  TextInput,
  type TextInputProps,
  View,
} from "react-native";

import { I18nNamespace } from "@/i18n/i18n.constants";
import { icon as iconSize, radius, spacing, typography } from "@/theme/theme";
import { useTheme } from "@/theme/useTheme";

export type PasswordFieldProps = Omit<
  TextInputProps,
  "secureTextEntry" | "style"
> & {
  ref?: Ref<ComponentRef<typeof TextInput>>;
};

/** A themed password input with a show/hide toggle. */
export const PasswordField = ({
  editable = true,
  ...props
}: PasswordFieldProps) => {
  const { t } = useTranslation(I18nNamespace.Auth);
  const { theme } = useTheme();
  const [visible, setVisible] = useState(false);

  return (
    <View
      style={[
        styles.field,
        { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    >
      <TextInput
        autoCapitalize="none"
        autoCorrect={false}
        placeholderTextColor={theme.textSecondary}
        {...props}
        editable={editable}
        secureTextEntry={!visible}
        style={[styles.input, { color: theme.textPrimary }]}
      />
      <Pressable
        accessibilityLabel={visible ? t("hidePassword") : t("showPassword")}
        accessibilityRole="button"
        disabled={!editable}
        hitSlop={8}
        style={styles.toggle}
        testID="password-toggle"
        onPress={() => setVisible((current) => !current)}
      >
        {visible ? (
          <EyeOffIcon color={theme.textSecondary} size={iconSize.md} />
        ) : (
          <EyeIcon color={theme.textSecondary} size={iconSize.md} />
        )}
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  field: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: radius.md,
    paddingRight: spacing.xs,
  },
  input: {
    flex: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    ...typography.body,
  },
  toggle: {
    padding: spacing.xs,
  },
});
