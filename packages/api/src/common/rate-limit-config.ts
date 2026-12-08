const DEFAULT_WINDOW_MS = 60_000;

/**
 * Rate limits for each scope. `env` is the start of the env vars that
 * override the defaults: `RATE_LIMIT_<env>_MAX` and `RATE_LIMIT_<env>_WINDOW_MS`.
 */
const RATE_LIMITS = {
  "auth:login:ip": { env: "AUTH_LOGIN_IP", max: 10 },
  "auth:login:email": { env: "AUTH_LOGIN_EMAIL", max: 5 },
  "auth:signup:ip": { env: "AUTH_SIGNUP_IP", max: 5 },
  "auth:resend-verification:ip": { env: "AUTH_RESEND_VERIFICATION_IP", max: 5 },
  "auth:resend-verification:email": {
    env: "AUTH_RESEND_VERIFICATION_EMAIL",
    max: 3,
  },
  "auth:forgot-password:ip": { env: "AUTH_FORGOT_PASSWORD_IP", max: 5 },
  "auth:forgot-password:email": { env: "AUTH_FORGOT_PASSWORD_EMAIL", max: 3 },
  "auth:reset-password:ip": { env: "AUTH_RESET_PASSWORD_IP", max: 10 },
  "auth:delete-account:user": { env: "AUTH_DELETE_ACCOUNT", max: 5 },
  "admin:login:ip": { env: "ADMIN_LOGIN_IP", max: 5 },
  "admin:login:email": { env: "ADMIN_LOGIN_EMAIL", max: 5 },
  "share:create:ip": { env: "SHARE_CREATE_IP", max: 10 },
} as const;

export type RateLimitScope = keyof typeof RATE_LIMITS;

function parsePositiveInt(name: string, defaultValue: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return defaultValue;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return defaultValue;
  return parsed;
}

/** Reads the env vars on each call, so tests can change a limit. */
export function getRateLimit(scope: RateLimitScope): {
  max: number;
  windowMs: number;
} {
  const { env, max } = RATE_LIMITS[scope];
  return {
    max: parsePositiveInt(`RATE_LIMIT_${env}_MAX`, max),
    windowMs: parsePositiveInt(
      `RATE_LIMIT_${env}_WINDOW_MS`,
      DEFAULT_WINDOW_MS,
    ),
  };
}
