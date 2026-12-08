import { Hono } from "hono";

import { ADMIN_SESSION_COOKIE_PATH } from "../../common/constants.js";
import {
  type AdminEnv,
  requireAdmin,
} from "../../middleware/admin-auth.middleware.js";
import authRouter from "./auth.routes.js";
import brandRequestsRouter from "./brand-requests.routes.js";
import sharesRouter from "./shares.routes.js";
import statsRouter from "./stats.routes.js";
import usersRouter from "./users.routes.js";

/** The only admin API paths that work without an admin session. */
export const ADMIN_PUBLIC_PATHS: ReadonlySet<string> = new Set([
  `${ADMIN_SESSION_COOKIE_PATH}/auth/login`,
  `${ADMIN_SESSION_COOKIE_PATH}/auth/logout`,
]);

/**
 * Admin panel API at `/api/v1/admin`. Not in the OpenAPI docs.
 *
 * Every route needs an admin session, except ADMIN_PUBLIC_PATHS. The check is
 * here, so a new route cannot forget it. A path that is not an exact match
 * (other case, encoded, trailing slash) also needs a session.
 */
const app = new Hono<AdminEnv>()
  .use(async (c, next) => {
    await next();
    // Admin data must not stay in the browser cache.
    c.header("Cache-Control", "no-store");
  })
  .use((c, next) =>
    ADMIN_PUBLIC_PATHS.has(c.req.path) ? next() : requireAdmin(c, next),
  )
  .route("/auth", authRouter)
  .route("/brand-requests", brandRequestsRouter)
  .route("/shares", sharesRouter)
  .route("/stats", statsRouter)
  .route("/users", usersRouter);

export default app;
