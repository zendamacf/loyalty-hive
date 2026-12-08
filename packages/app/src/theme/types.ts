import type { ExplicitThemeMode } from "./theme.constants";

export type Theme = {
  mode: ExplicitThemeMode;
  background: string;
  surface: string;
  cardFallback: string;
  textPrimary: string;
  textSecondary: string;
  border: string;
  primary: string;
  /** Text and icons on a `primary` background. */
  onPrimary: string;
  error: string;
  /** Text and icons on an `error` background. */
  onError: string;
  success: string;
  menuShadow: string;
  touchHighlight: string;
};
