import { getBrightnessAsync, setBrightnessAsync } from "expo-brightness";
import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { AppState } from "react-native";

/**
 * Full brightness while the screen is focused, so a scanner can read the code.
 * The earlier level comes back when the screen loses focus or the app goes to
 * the background: on iOS the change applies to the whole device.
 */
export function useMaxBrightness(): void {
  useFocusEffect(
    useCallback(() => {
      let previous: number | null = null;
      let focused = true;

      const brighten = () => {
        if (previous !== null) return;
        void getBrightnessAsync().then((level) => {
          // The app may have left the foreground while the level was read.
          if (
            !focused ||
            previous !== null ||
            AppState.currentState !== "active"
          ) {
            return;
          }
          previous = level;
          void setBrightnessAsync(1);
        });
      };

      const restore = () => {
        if (previous === null) return;
        void setBrightnessAsync(previous);
        previous = null;
      };

      brighten();
      const subscription = AppState.addEventListener("change", (state) => {
        if (state === "active") {
          brighten();
        } else {
          restore();
        }
      });

      return () => {
        focused = false;
        subscription.remove();
        restore();
      };
    }, []),
  );
}
