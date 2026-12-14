import Constants from "expo-constants";
import { Platform } from "react-native";

/** Store page for this build, or `null` when the app is not in a store for this platform. */
export function getStoreUrl(): string | null {
  const androidPackage = Constants.expoConfig?.android?.package;

  return Platform.OS === "android" && androidPackage
    ? `https://play.google.com/store/apps/details?id=${androidPackage}`
    : null;
}
