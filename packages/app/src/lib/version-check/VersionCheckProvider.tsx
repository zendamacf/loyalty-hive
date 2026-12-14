import { type ReactNode, useEffect, useState } from "react";
import { Platform } from "react-native";

import { ForceUpdateScreen } from "@/components/ForceUpdateScreen";
import { getApiV1MetaAppVersion } from "@/lib/api-client";
import { authApiHeaders } from "@/lib/api-client/auth-api-headers";
import { getAppVersion } from "@/lib/app-version";

import { isBelowMinimumVersion } from "./compareSemver";
import { getStoreUrl } from "./store-urls";

/** The app opens anyway when the check takes longer than this. */
export const VERSION_CHECK_TIMEOUT_MS = 3000;

type Status = "checking" | "ok" | "updateRequired";

/** Skip when there is no store to update from (web, unreleased platforms): blocking would leave the user stuck. */
function shouldSkipVersionCheck(): boolean {
  return (
    process.env.EXPO_PUBLIC_SKIP_VERSION_CHECK === "true" ||
    getStoreUrl() === null
  );
}

async function isUpdateRequired(signal: AbortSignal): Promise<boolean> {
  const platform = Platform.OS;

  if (platform !== "android" && platform !== "ios") {
    return false;
  }

  try {
    const { data } = await getApiV1MetaAppVersion({
      headers: { ...authApiHeaders(), "x-app-platform": platform },
      signal,
    });

    return (
      data !== undefined &&
      isBelowMinimumVersion(getAppVersion(), data.minimumVersion)
    );
  } catch {
    return false;
  }
}

/** Shows the update screen when the API says this app version is too old. Fails open on errors and timeouts. */
export function VersionCheckProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>(() =>
    shouldSkipVersionCheck() ? "ok" : "checking",
  );

  useEffect(() => {
    if (status !== "checking") {
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      VERSION_CHECK_TIMEOUT_MS,
    );

    void isUpdateRequired(controller.signal).then((updateRequired) => {
      if (!cancelled) {
        setStatus(updateRequired ? "updateRequired" : "ok");
      }
    });

    return () => {
      cancelled = true;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [status]);

  if (status === "checking") {
    return null;
  }

  if (status === "updateRequired") {
    return <ForceUpdateScreen />;
  }

  return children;
}
