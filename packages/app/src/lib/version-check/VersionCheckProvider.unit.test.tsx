import { beforeEach, describe, expect, it, mock } from "bun:test";
import { render, waitFor } from "@testing-library/react-native";
import { Text } from "react-native";

import "@/i18n";

mock.module("expo-linking", () => ({
  openURL: mock(() => Promise.resolve()),
}));

type MetaAppVersionResult =
  | {
      data: {
        platform: "android" | "ios";
        minimumVersion: string;
      };
      error?: undefined;
    }
  | {
      data?: undefined;
      error: { error: string };
    };

const getApiV1MetaAppVersionMock = mock(
  (_options?: { signal?: AbortSignal }): Promise<MetaAppVersionResult> =>
    Promise.resolve({
      data: {
        platform: "ios",
        minimumVersion: "99.0.0",
      },
      error: undefined,
    }),
);

mock.module("@/lib/api-client", () => ({
  getApiV1MetaAppVersion: getApiV1MetaAppVersionMock,
}));

const getStoreUrlMock = mock((): string | null => "https://example.com/store");

mock.module("./store-urls", () => ({
  getStoreUrl: getStoreUrlMock,
}));

const { VERSION_CHECK_TIMEOUT_MS, VersionCheckProvider } = await import(
  "./VersionCheckProvider"
);

describe("[Unit] VersionCheckProvider", () => {
  beforeEach(() => {
    getApiV1MetaAppVersionMock.mockClear();
    getApiV1MetaAppVersionMock.mockImplementation(() =>
      Promise.resolve({
        data: {
          platform: "ios",
          minimumVersion: "99.0.0",
        },
        error: undefined,
      }),
    );
    getStoreUrlMock.mockClear();
    getStoreUrlMock.mockImplementation(() => "https://example.com/store");
    process.env.EXPO_PUBLIC_SKIP_VERSION_CHECK = "";
  });

  it("renders children when the app version satisfies the minimum", async () => {
    getApiV1MetaAppVersionMock.mockImplementationOnce(() =>
      Promise.resolve({
        data: {
          platform: "ios",
          minimumVersion: "0.0.1",
        },
        error: undefined,
      }),
    );

    const screen = await render(
      <VersionCheckProvider>
        <Text>App content</Text>
      </VersionCheckProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("App content")).toBeTruthy();
    });
  });

  it("blocks the app when the current version is below the minimum", async () => {
    const screen = await render(
      <VersionCheckProvider>
        <Text>App content</Text>
      </VersionCheckProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("Update required")).toBeTruthy();
    });

    expect(screen.queryByText("App content")).toBeNull();
  });

  it("fails open when the version check request fails", async () => {
    getApiV1MetaAppVersionMock.mockImplementationOnce(() =>
      Promise.resolve({
        data: undefined,
        error: { error: "Service unavailable" },
      }),
    );

    const screen = await render(
      <VersionCheckProvider>
        <Text>App content</Text>
      </VersionCheckProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("App content")).toBeTruthy();
    });
  });

  it("skips the version check when EXPO_PUBLIC_SKIP_VERSION_CHECK is true", async () => {
    process.env.EXPO_PUBLIC_SKIP_VERSION_CHECK = "true";

    const screen = await render(
      <VersionCheckProvider>
        <Text>App content</Text>
      </VersionCheckProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("App content")).toBeTruthy();
    });

    expect(getApiV1MetaAppVersionMock).not.toHaveBeenCalled();
  });

  it("skips the version check when there is no store to update from", async () => {
    getStoreUrlMock.mockImplementation(() => null);

    const screen = await render(
      <VersionCheckProvider>
        <Text>App content</Text>
      </VersionCheckProvider>,
    );

    expect(screen.getByText("App content")).toBeTruthy();
    expect(getApiV1MetaAppVersionMock).not.toHaveBeenCalled();
  });

  it("fails open when the version check times out", async () => {
    getApiV1MetaAppVersionMock.mockImplementationOnce(
      (options?: { signal?: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          options?.signal?.addEventListener("abort", () =>
            reject(new Error("Aborted")),
          );
        }),
    );

    const screen = await render(
      <VersionCheckProvider>
        <Text>App content</Text>
      </VersionCheckProvider>,
    );

    await waitFor(
      () => {
        expect(screen.getByText("App content")).toBeTruthy();
      },
      { timeout: VERSION_CHECK_TIMEOUT_MS + 1000 },
    );
  });
});
