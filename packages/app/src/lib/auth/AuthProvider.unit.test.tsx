import { afterEach, beforeEach, describe, expect, it } from "bun:test";

import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { Routes } from "@/constants/routes.constants";
import { ANALYTICS_USER_ID_STORAGE_KEY } from "@/lib/analytics";
import {
  getAnalyticsIdentityMode,
  resetAnalyticsIdentityForTests,
  setAnalyticsIdentityMode,
} from "@/lib/analytics/analytics-state";
import { getBearerToken, setBearerToken } from "@/lib/api-client/setup";
import {
  handleUnauthorized,
  setUnauthorizedHandler,
} from "@/lib/api-client/unauthorized";
import { loadCachedCards, saveCachedCards } from "@/lib/offline-cache";
import { queryClient } from "@/lib/query-client";
import { testCards } from "../../../test/fixtures/cards";
import {
  getApiV1AuthMeMock,
  networkErrorResult,
  resetApiMocks,
} from "../../../test/mocks/api-client";
import { getExpoRouterMocks } from "../../../test/mocks/expo-router";
import {
  clearSecureStoreMock,
  secureStoreDeleteMock,
  secureStoreSetMock,
  setSecureStoreItem,
} from "../../../test/mocks/expo-secure-store";

import {
  clearUserMock,
  identifyUserMock,
  isInitializedMock,
} from "../../../test/mocks/expo-umami";
import { AuthProvider, useAuth } from "./AuthProvider";
import { AUTH_TOKEN_STORAGE_KEY } from "./auth.constants";

const expoRouterMocks = getExpoRouterMocks();

const wrapper = ({ children }: { children: ReactNode }) => (
  <AuthProvider>{children}</AuthProvider>
);

describe("[Unit] AuthProvider", () => {
  beforeEach(() => {
    clearSecureStoreMock();
    setBearerToken(undefined);
    setUnauthorizedHandler(undefined);
    expoRouterMocks.replace.mockClear();
    queryClient.clear();
    getApiV1AuthMeMock.mockClear();
    isInitializedMock.mockReturnValue(true);
    identifyUserMock.mockClear();
    clearUserMock.mockClear();
    resetAnalyticsIdentityForTests();
    getApiV1AuthMeMock.mockImplementation(() =>
      Promise.resolve({
        data: {
          id: "00000000-0000-4000-8000-000000000001",
          email: "test@example.com",
          emailVerified: true,
        },
        error: undefined,
      }),
    );
  });

  afterEach(() => {
    resetApiMocks();
  });

  it("throws when useAuth is used outside AuthProvider", async () => {
    expect(async () => await renderHook(() => useAuth())).toThrow(
      "useAuth must be used within AuthProvider",
    );
  });

  it("restores an existing session from secure storage", async () => {
    setSecureStoreItem(AUTH_TOKEN_STORAGE_KEY, "stored-jwt");

    const { result } = await renderHook(() => useAuth(), { wrapper });

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
      expect(result.current.user).toEqual({
        id: "00000000-0000-4000-8000-000000000001",
        email: "test@example.com",
        emailVerified: true,
      });
    });

    expect(result.current.isAuthenticated).toBe(true);
    expect(getBearerToken()).toBe("stored-jwt");
    expect(getApiV1AuthMeMock).toHaveBeenCalledTimes(1);
  });

  it("starts unauthenticated when no token is stored", async () => {
    const { result } = await renderHook(() => useAuth(), { wrapper });

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    expect(result.current.isAuthenticated).toBe(false);
    expect(getBearerToken()).toBeUndefined();
  });

  it("signIn persists the token and marks the user authenticated", async () => {
    const { result } = await renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(result.current.isReady).toBe(true));

    await act(async () => {
      await result.current.signIn("fresh-jwt");
    });

    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.user).toEqual({
      id: "00000000-0000-4000-8000-000000000001",
      email: "test@example.com",
      emailVerified: true,
    });
    expect(getBearerToken()).toBe("fresh-jwt");
    expect(secureStoreSetMock).toHaveBeenCalledWith(
      AUTH_TOKEN_STORAGE_KEY,
      "fresh-jwt",
    );
    expect(getApiV1AuthMeMock).toHaveBeenCalledTimes(1);
  });

  it("signOut clears the session and query cache", async () => {
    setSecureStoreItem(AUTH_TOKEN_STORAGE_KEY, "stored-jwt");
    queryClient.setQueryData(["cards"], [{ id: "1" }]);

    const { result } = await renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(result.current.isAuthenticated).toBe(true));
    setAnalyticsIdentityMode("identified");

    await act(async () => {
      await result.current.signOut();
    });

    expect(getAnalyticsIdentityMode()).toBe("deferred");
    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.user).toBeNull();
    expect(getBearerToken()).toBeUndefined();
    expect(queryClient.getQueryData(["cards"])).toBeUndefined();
    expect(clearUserMock).toHaveBeenCalledTimes(1);
    expect(secureStoreDeleteMock).toHaveBeenCalledWith(
      ANALYTICS_USER_ID_STORAGE_KEY,
    );
  });

  it("signOut removes cached cards", async () => {
    setSecureStoreItem(AUTH_TOKEN_STORAGE_KEY, "stored-jwt");
    await saveCachedCards("alphabetical", testCards);
    expect(await loadCachedCards("alphabetical")).toHaveLength(
      testCards.length,
    );

    const { result } = await renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.isAuthenticated).toBe(true));

    await act(async () => {
      await result.current.signOut();
    });

    expect(await loadCachedCards("alphabetical")).toBeNull();
  });

  it("keeps the user when the API is unreachable", async () => {
    setSecureStoreItem(AUTH_TOKEN_STORAGE_KEY, "stored-jwt");
    const { result } = await renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.user).not.toBeNull());

    getApiV1AuthMeMock.mockImplementation(networkErrorResult);
    await act(async () => {
      await result.current.refreshUser();
    });

    expect(result.current.user?.email).toBe("test@example.com");
    expect(result.current.userUnreachable).toBe(true);
  });

  it("marks the user unreachable when the session is restored offline", async () => {
    setSecureStoreItem(AUTH_TOKEN_STORAGE_KEY, "stored-jwt");
    getApiV1AuthMeMock.mockImplementation(networkErrorResult);

    const { result } = await renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(result.current.userUnreachable).toBe(true));
    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.user).toBeNull();
  });

  it("signOut removes the token even when an earlier step fails", async () => {
    setSecureStoreItem(AUTH_TOKEN_STORAGE_KEY, "stored-jwt");
    const { result } = await renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.isAuthenticated).toBe(true));

    secureStoreDeleteMock.mockImplementationOnce(async () => {
      throw new Error("keychain unavailable");
    });
    await act(async () => {
      await result.current.signOut();
    });

    expect(result.current.isAuthenticated).toBe(false);
    expect(getBearerToken()).toBeUndefined();
    expect(secureStoreDeleteMock).toHaveBeenCalledWith(AUTH_TOKEN_STORAGE_KEY);
  });

  it("registers an unauthorized handler that signs out and returns to login", async () => {
    setSecureStoreItem(AUTH_TOKEN_STORAGE_KEY, "stored-jwt");

    const { result } = await renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(result.current.isAuthenticated).toBe(true));

    await act(async () => {
      await handleUnauthorized();
    });

    expect(result.current.isAuthenticated).toBe(false);
    expect(getBearerToken()).toBeUndefined();
    expect(expoRouterMocks.replace).toHaveBeenCalledWith(Routes.LOGIN);
  });

  it("clears the unauthorized handler on unmount", async () => {
    const { result, unmount } = await renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(result.current.isReady).toBe(true));

    // Registered while mounted.
    await act(async () => {
      await handleUnauthorized();
    });
    expect(expoRouterMocks.replace).toHaveBeenCalledWith(Routes.LOGIN);
    expoRouterMocks.replace.mockClear();

    await unmount();
    await handleUnauthorized();

    expect(expoRouterMocks.replace).not.toHaveBeenCalled();
  });
});
