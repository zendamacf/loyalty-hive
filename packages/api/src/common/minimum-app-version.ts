import { z } from "zod";

export const MINIMUM_APP_VERSIONS = {
  android: "0.0.1",
  ios: "0.0.1",
} as const;

export const appPlatformSchema = z.enum(
  Object.keys(MINIMUM_APP_VERSIONS) as [keyof typeof MINIMUM_APP_VERSIONS],
);
