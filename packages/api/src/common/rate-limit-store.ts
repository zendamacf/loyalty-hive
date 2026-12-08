type Bucket = {
  count: number;
  resetAt: number;
};

export type RateLimitConsumeResult =
  | { allowed: true }
  | { allowed: false; retryAfterSec: number };

/** How often expired buckets are removed. */
const SWEEP_INTERVAL_MS = 60_000;

export class InMemoryRateLimitStore {
  private buckets = new Map<string, Bucket>();
  private nextSweepAt = 0;

  consume(key: string, max: number, windowMs: number): RateLimitConsumeResult {
    const now = Date.now();
    this.sweep(now);
    let bucket = this.buckets.get(key);

    if (!bucket || now >= bucket.resetAt) {
      bucket = { count: 0, resetAt: now + windowMs };
      this.buckets.set(key, bucket);
    }

    if (bucket.count >= max) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
      };
    }

    bucket.count += 1;
    return { allowed: true };
  }

  /** Number of buckets in memory. */
  get size(): number {
    return this.buckets.size;
  }

  reset(): void {
    this.buckets.clear();
  }

  /** Removes expired buckets, so keys that are used once do not stay in memory. */
  private sweep(now: number): void {
    if (now < this.nextSweepAt) return;
    this.nextSweepAt = now + SWEEP_INTERVAL_MS;
    for (const [key, bucket] of this.buckets) {
      if (now >= bucket.resetAt) this.buckets.delete(key);
    }
  }
}

export const rateLimitStore = new InMemoryRateLimitStore();
