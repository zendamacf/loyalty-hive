import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { waitFor } from "@testing-library/react-native";

import { AUTH_TOKEN_STORAGE_KEY } from "@/lib/auth/auth.constants";
import {
  getApiV1AuthMeMock,
  networkErrorResult,
  postApiV1AuthVerifyEmailMock,
  resetApiMocks,
} from "../../test/mocks/api-client";
import { getExpoRouterMocks } from "../../test/mocks/expo-router";
import {
  clearSecureStoreMock,
  setSecureStoreItem,
} from "../../test/mocks/expo-secure-store";
import { renderWithProviders } from "../../test/render";
import { VerifyEmailScreen } from "./VerifyEmailScreen";

const expoRouterMocks = getExpoRouterMocks();

describe("[Integration] VerifyEmailScreen", () => {
  beforeEach(() => {
    clearSecureStoreMock();
    expoRouterMocks.params = { token: "verify-token" };
    postApiV1AuthVerifyEmailMock.mockClear();
    postApiV1AuthVerifyEmailMock.mockImplementation(() =>
      Promise.resolve({ data: { verified: true }, error: undefined }),
    );
    getApiV1AuthMeMock.mockClear();
  });

  afterEach(() => {
    resetApiMocks();
    expoRouterMocks.params = {};
  });

  it("verifies the token once while the session is restored", async () => {
    setSecureStoreItem(AUTH_TOKEN_STORAGE_KEY, "stored-token");

    const { getByText } = await renderWithProviders(<VerifyEmailScreen />);

    await waitFor(() => {
      expect(getByText("Your email is verified.")).toBeTruthy();
    });
    expect(postApiV1AuthVerifyEmailMock).toHaveBeenCalledTimes(1);
  });

  it("shows the invalid link message for a 400", async () => {
    postApiV1AuthVerifyEmailMock.mockImplementation(() =>
      Promise.resolve({
        data: undefined,
        error: { error: "Invalid or expired verification link" },
        response: { status: 400 },
      }),
    );

    const { getByText } = await renderWithProviders(<VerifyEmailScreen />);

    await waitFor(() => {
      expect(
        getByText("This verification link is invalid or has expired."),
      ).toBeTruthy();
    });
  });

  it("shows the offline message when there is no network", async () => {
    postApiV1AuthVerifyEmailMock.mockImplementation(networkErrorResult);

    const { getByText } = await renderWithProviders(<VerifyEmailScreen />);

    await waitFor(() => {
      expect(
        getByText("You're offline. Connect to the internet to make changes."),
      ).toBeTruthy();
    });
  });

  it("asks for a token when the link has none", async () => {
    expoRouterMocks.params = {};

    const { getByText } = await renderWithProviders(<VerifyEmailScreen />);

    await waitFor(() => {
      expect(
        getByText("This link is missing a verification token."),
      ).toBeTruthy();
    });
    expect(postApiV1AuthVerifyEmailMock).not.toHaveBeenCalled();
  });
});
