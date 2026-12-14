import { describe, expect, it } from "bun:test";

import { isBelowMinimumVersion } from "./compareSemver";

describe("[Unit] isBelowMinimumVersion", () => {
  it("treats invalid versions as not below minimum", () => {
    expect(isBelowMinimumVersion("unknown", "1.0.0")).toBe(false);
    expect(isBelowMinimumVersion("1.0.0", "invalid")).toBe(false);
    expect(isBelowMinimumVersion("1.2", "1.0.0")).toBe(false);
  });

  it("detects when the current version is below the minimum", () => {
    expect(isBelowMinimumVersion("0.0.1", "1.0.0")).toBe(true);
    expect(isBelowMinimumVersion("1.0.0", "1.0.1")).toBe(true);
    expect(isBelowMinimumVersion("1.9.9", "2.0.0")).toBe(true);
  });

  it("does not block equal or newer versions", () => {
    expect(isBelowMinimumVersion("1.1.10", "1.1.10")).toBe(false);
    expect(isBelowMinimumVersion("1.2.0", "1.1.10")).toBe(false);
    expect(isBelowMinimumVersion("2.0.0", "1.9.9")).toBe(false);
  });
});
