import { afterEach, beforeEach, describe, expect, it } from "bun:test";

import {
  getApiV1AuthMeMock,
  networkErrorResult,
  resetApiMocks,
} from "../../../test/mocks/api-client";
import { fetchCurrentUser } from "./current-user";

describe("[Unit] fetchCurrentUser", () => {
  beforeEach(() => {
    getApiV1AuthMeMock.mockClear();
  });

  afterEach(() => {
    resetApiMocks();
  });

  it("returns the current user when /me succeeds", async () => {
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

    await expect(fetchCurrentUser()).resolves.toEqual({
      user: {
        id: "00000000-0000-4000-8000-000000000001",
        email: "test@example.com",
        emailVerified: true,
      },
      unreachable: false,
    });
  });

  it("returns no user when /me returns an error", async () => {
    getApiV1AuthMeMock.mockImplementation(() =>
      Promise.resolve({
        data: undefined,
        error: { error: "Unauthorized" },
        response: { status: 401 },
      }),
    );

    await expect(fetchCurrentUser()).resolves.toEqual({
      user: null,
      unreachable: false,
    });
  });

  it("marks the API unreachable when there is no response", async () => {
    getApiV1AuthMeMock.mockImplementation(networkErrorResult);

    await expect(fetchCurrentUser()).resolves.toEqual({
      user: null,
      unreachable: true,
    });
  });
});
