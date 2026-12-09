const WINDOW_MS = 60_000;

/** Requests allowed per scope in each 60-second window. Not configurable. */
const RATE_LIMITS = {
  "auth:login:ip": 10,
  "auth:login:email": 5,
  "auth:signup:ip": 5,
  "auth:resend-verification:ip": 5,
  "auth:resend-verification:email": 3,
  "auth:forgot-password:ip": 5,
  "auth:forgot-password:email": 3,
  "auth:reset-password:ip": 10,
  "auth:delete-account:user": 5,
  "admin:login:ip": 5,
  "admin:login:email": 5,
  "share:create:ip": 10,
} satisfies Record<string, number>;

export type RateLimitScope = keyof typeof RATE_LIMITS;

let disabledForTests = false;
const overrides = new Map<RateLimitScope, number>();

/** Returns the limit for a scope, or `null` when the scope is not limited. */
export function getRateLimit(
  scope: RateLimitScope,
): { max: number; windowMs: number } | null {
  const override = overrides.get(scope);
  if (override !== undefined) return { max: override, windowMs: WINDOW_MS };
  if (disabledForTests) return null;
  return { max: RATE_LIMITS[scope], windowMs: WINDOW_MS };
}

/** Tests only: turns off every scope that has no override. */
export function disableRateLimitsForTests(): void {
  disabledForTests = true;
}

/** Tests only: sets a limit for one scope, even when limits are off. */
export function setRateLimitForTests(scope: RateLimitScope, max: number): void {
  overrides.set(scope, max);
}

/** Tests only: removes the limits set with `setRateLimitForTests`. */
export function resetRateLimitOverrides(): void {
  overrides.clear();
}
