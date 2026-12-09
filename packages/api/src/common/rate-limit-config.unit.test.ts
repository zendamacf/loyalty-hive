import { describe, expect, it } from "bun:test";

import {
  getRateLimit,
  resetRateLimitOverrides,
  setRateLimitForTests,
} from "./rate-limit-config";

describe("[Unit] rate limit config", () => {
  it("turns off scopes without an override in tests", () => {
    expect(getRateLimit("auth:login:ip")).toBeNull();
  });

  it("uses the override for one scope only", () => {
    setRateLimitForTests("auth:login:ip", 2);
    expect(getRateLimit("auth:login:ip")).toEqual({ max: 2, windowMs: 60_000 });
    expect(getRateLimit("auth:login:email")).toBeNull();
  });

  it("removes overrides on reset", () => {
    setRateLimitForTests("share:create:ip", 1);
    resetRateLimitOverrides();
    expect(getRateLimit("share:create:ip")).toBeNull();
  });
});
