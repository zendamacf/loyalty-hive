import { eq } from "drizzle-orm";
import type { MiddlewareHandler } from "hono";
import { verify } from "hono/jwt";
import { config } from "../common/config";
import {
  EMAIL_NOT_VERIFIED_MESSAGE,
  Forbidden,
  Unauthorized,
} from "../common/error";
import { addBreadcrumb } from "../common/sentry-breadcrumbs";
import { db } from "../db/client.js";
import { users } from "../db/schema.js";

export type AuthEnv = {
  Variables: {
    userId: string;
    emailVerified: boolean;
  };
};

export const USER_UNAUTHORIZED_MESSAGE =
  "You must be logged in to access this resource";

/** Returns the user id and issue time, or null when the token is not valid. */
async function verifyAccessToken(
  token: string,
): Promise<{ userId: string; issuedAt: number } | null> {
  try {
    const payload = await verify(token, config.jwt.accessSecret, "HS256");
    // hono/jwt checks exp and iat only when they are present. Require them,
    // so that no token is valid forever.
    if (
      typeof payload.sub !== "string" ||
      typeof payload.exp !== "number" ||
      typeof payload.iat !== "number"
    ) {
      return null;
    }
    return { userId: payload.sub, issuedAt: payload.iat };
  } catch {
    return null;
  }
}

/** Sets `userId` and `emailVerified`. */
export const requireUserAuth: MiddlewareHandler<AuthEnv> = async (c, next) => {
  const authHeader = c.req.header("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
  const session = token ? await verifyAccessToken(token) : null;
  if (!session) throw Unauthorized(USER_UNAUTHORIZED_MESSAGE);

  // Reject tokens for deleted accounts and tokens issued before the last password change.
  const [user] = await db
    .select({
      passwordChangedAt: users.passwordChangedAt,
      deletedAt: users.deletedAt,
      emailVerifiedAt: users.emailVerifiedAt,
    })
    .from(users)
    .where(eq(users.id, session.userId));
  // No row: the account was removed. A deleted row: it awaits the final purge.
  if (!user || user.deletedAt) {
    throw Unauthorized(USER_UNAUTHORIZED_MESSAGE);
  }
  if (
    user.passwordChangedAt &&
    session.issuedAt < Math.floor(user.passwordChangedAt.getTime() / 1000)
  ) {
    throw Unauthorized(USER_UNAUTHORIZED_MESSAGE);
  }

  c.set("userId", session.userId);
  c.set("emailVerified", user.emailVerifiedAt !== null);
  addBreadcrumb({ category: "auth", message: "User authenticated" });
  return next();
};

/** Run after `requireUserAuth`. */
export const requireEmailVerified: MiddlewareHandler<AuthEnv> = async (
  c,
  next,
) => {
  if (!c.get("emailVerified")) {
    throw Forbidden(EMAIL_NOT_VERIFIED_MESSAGE);
  }
  return next();
};
