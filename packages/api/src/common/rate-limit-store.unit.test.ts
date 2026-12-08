import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  setSystemTime,
} from "bun:test";

import { InMemoryRateLimitStore } from "./rate-limit-store";

describe("[Unit] InMemoryRateLimitStore", () => {
  let store: InMemoryRateLimitStore;

  beforeEach(() => {
    store = new InMemoryRateLimitStore();
  });

  afterEach(() => {
    setSystemTime();
  });

  it("allows requests up to the max within a window", () => {
    expect(store.consume("key", 2, 60_000).allowed).toBe(true);
    expect(store.consume("key", 2, 60_000).allowed).toBe(true);
    expect(store.consume("key", 2, 60_000).allowed).toBe(false);
  });

  it("tracks separate keys independently", () => {
    expect(store.consume("a", 1, 60_000).allowed).toBe(true);
    expect(store.consume("b", 1, 60_000).allowed).toBe(true);
    expect(store.consume("a", 1, 60_000).allowed).toBe(false);
  });

  it("reset clears all buckets", () => {
    store.consume("key", 1, 60_000);
    store.reset();
    expect(store.consume("key", 1, 60_000).allowed).toBe(true);
  });

  it("removes expired buckets", () => {
    const start = Date.now();
    setSystemTime(start);
    store.consume("short", 1, 1_000);
    store.consume("long", 1, 10 * 60_000);
    expect(store.size).toBe(2);

    setSystemTime(start + 2 * 60_000);
    store.consume("other", 1, 1_000);
    expect(store.size).toBe(2);
    expect(store.consume("long", 1, 10 * 60_000).allowed).toBe(false);
  });
});
