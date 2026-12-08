import { describe, expect, it } from "bun:test";

import { generateToken, hashToken } from "./tokens";

describe("[Unit] tokens", () => {
  it("generates a different base64url token each time", () => {
    const token = generateToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(generateToken()).not.toBe(token);
  });

  it("hashes tokens deterministically", () => {
    expect(hashToken("abc")).toBe(hashToken("abc"));
    expect(hashToken("abc")).not.toBe(hashToken("def"));
  });
});
