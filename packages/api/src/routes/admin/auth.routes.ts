import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { validator } from "hono-openapi";
import z from "zod";

import {
  clearAdminSessionCookie,
  isAdminAuthConfigured,
  setAdminSessionCookie,
  signAdminToken,
} from "../../common/admin-session.js";
import { Unauthorized } from "../../common/error.js";
import { verifyPassword } from "../../common/password-hash.js";
import { loginPasswordSchema } from "../../common/password-policy.js";
import { emailSchema } from "../../common/validation.js";
import { db } from "../../db/client.js";
import { adminUsers, lower } from "../../db/schema.js";
import type { AdminEnv } from "../../middleware/admin-auth.middleware.js";
import {
  adminLoginEmailRateLimit,
  adminLoginIpRateLimit,
} from "../../middleware/rate-limit.middleware.js";

const loginBodySchema = z.object({
  email: emailSchema,
  password: loginPasswordSchema.max(1024, "Password is too long"),
});

const INVALID_CREDENTIALS_MESSAGE = "Invalid email or password";

const app = new Hono<AdminEnv>()
  .post(
    "/login",
    adminLoginIpRateLimit,
    validator("json", loginBodySchema),
    adminLoginEmailRateLimit,
    async (c) => {
      if (!isAdminAuthConfigured()) {
        throw new HTTPException(503, {
          message: "Admin login is not configured",
        });
      }

      const { email, password } = c.req.valid("json");
      const [admin] = await db
        .select({
          id: adminUsers.id,
          email: adminUsers.email,
          passwordHash: adminUsers.passwordHash,
          disabledAt: adminUsers.disabledAt,
        })
        .from(adminUsers)
        .where(eq(lower(adminUsers.email), email));

      const valid = await verifyPassword(password, admin?.passwordHash);
      if (!admin || !valid || admin.disabledAt) {
        throw Unauthorized(INVALID_CREDENTIALS_MESSAGE);
      }

      setAdminSessionCookie(c, await signAdminToken(admin.id));
      return c.json({ id: admin.id, email: admin.email });
    },
  )
  .post("/logout", (c) => {
    clearAdminSessionCookie(c);
    return c.body(null, 204);
  })
  // admin.router checks the session for /me.
  .get("/me", async (c) => {
    const [admin] = await db
      .select({ id: adminUsers.id, email: adminUsers.email })
      .from(adminUsers)
      .where(eq(adminUsers.id, c.get("adminId")));
    return c.json(admin);
  });

export default app;
