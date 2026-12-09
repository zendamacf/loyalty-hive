import type { Context, MiddlewareHandler } from "hono";

import { getClientIp } from "../common/client-ip.js";
import { TooManyRequests } from "../common/error.js";
import {
  getRateLimit,
  type RateLimitScope,
} from "../common/rate-limit-config.js";
import { rateLimitStore } from "../common/rate-limit-store.js";

type RateLimitKey = (c: Context) => string;

/** Run after the JSON validator. */
const byEmail: RateLimitKey = (c) =>
  (c.req.valid("json" as never) as { email: string }).email;

/** Run after `requireUserAuth`. */
const byUser: RateLimitKey = (c) => c.get("userId") as string;

function rateLimit(
  scope: RateLimitScope,
  key: RateLimitKey,
): MiddlewareHandler {
  return async (c, next) => {
    const limit = getRateLimit(scope);
    if (!limit) return next();
    const result = rateLimitStore.consume(
      `${scope}:${key(c)}`,
      limit.max,
      limit.windowMs,
    );
    if (!result.allowed) {
      c.header("Retry-After", String(result.retryAfterSec));
      throw TooManyRequests("Too many requests");
    }
    return next();
  };
}

export const authLoginIpRateLimit = rateLimit("auth:login:ip", getClientIp);
export const authLoginEmailRateLimit = rateLimit("auth:login:email", byEmail);
export const authSignupIpRateLimit = rateLimit("auth:signup:ip", getClientIp);
export const authResendVerificationIpRateLimit = rateLimit(
  "auth:resend-verification:ip",
  getClientIp,
);
export const authResendVerificationEmailRateLimit = rateLimit(
  "auth:resend-verification:email",
  byEmail,
);
export const authForgotPasswordIpRateLimit = rateLimit(
  "auth:forgot-password:ip",
  getClientIp,
);
export const authForgotPasswordEmailRateLimit = rateLimit(
  "auth:forgot-password:email",
  byEmail,
);
export const authResetPasswordIpRateLimit = rateLimit(
  "auth:reset-password:ip",
  getClientIp,
);
/** Limits wrong-password guesses. */
export const authDeleteAccountRateLimit = rateLimit(
  "auth:delete-account:user",
  byUser,
);
export const adminLoginIpRateLimit = rateLimit("admin:login:ip", getClientIp);
export const adminLoginEmailRateLimit = rateLimit("admin:login:email", byEmail);
export const shareCreateIpRateLimit = rateLimit("share:create:ip", getClientIp);
