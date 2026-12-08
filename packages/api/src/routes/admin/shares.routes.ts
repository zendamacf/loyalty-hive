import { and, count, desc, eq, gt, sql } from "drizzle-orm";
import { alias, unionAll } from "drizzle-orm/pg-core";
import { Hono } from "hono";
import { validator } from "hono-openapi";
import z from "zod";

import { db } from "../../db/client.js";
import {
  cardShares,
  shareInvites,
  shareScopes,
  users,
} from "../../db/schema.js";
import type { AdminEnv } from "../../middleware/admin-auth.middleware.js";

export const ADMIN_SHARES_DEFAULT_LIMIT = 50;
export const ADMIN_SHARES_MAX_LIMIT = 100;

/** `accepted`: a share in `card_shares`. `pending`: an invite not yet accepted, cancelled or expired. */
const adminShareStatuses = ["accepted", "pending"] as const;
type AdminShareStatus = (typeof adminShareStatuses)[number];
type ShareScope = (typeof shareScopes)[number];

const listQuerySchema = z.object({
  scope: z.enum(shareScopes).optional(),
  status: z.enum(adminShareStatuses).optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(ADMIN_SHARES_MAX_LIMIT)
    .default(ADMIN_SHARES_DEFAULT_LIMIT),
  offset: z.coerce.number().int().min(0).default(0),
});

const owners = alias(users, "owners");
const recipients = alias(users, "recipients");

function acceptedShares(scope?: ShareScope) {
  return db
    .select({
      id: cardShares.id,
      status: sql<AdminShareStatus>`'accepted'`.as("status"),
      scope: cardShares.scope,
      ownerEmail: owners.email,
      recipientEmail: sql<string | null>`${recipients.email}`.as(
        "recipient_email",
      ),
      createdAt: cardShares.createdAt,
    })
    .from(cardShares)
    .innerJoin(owners, eq(owners.id, cardShares.ownerId))
    .innerJoin(recipients, eq(recipients.id, cardShares.recipientId))
    .where(scope ? eq(cardShares.scope, scope) : undefined);
}

/** The recipient email is not returned: it can belong to someone with no account. */
function pendingInvites(scope?: ShareScope) {
  return db
    .select({
      id: shareInvites.id,
      status: sql<AdminShareStatus>`'pending'`.as("status"),
      scope: shareInvites.scope,
      ownerEmail: owners.email,
      recipientEmail: sql<string | null>`null::text`.as("recipient_email"),
      createdAt: shareInvites.createdAt,
    })
    .from(shareInvites)
    .innerJoin(owners, eq(owners.id, shareInvites.ownerId))
    .where(
      and(
        eq(shareInvites.status, "pending"),
        gt(shareInvites.expiresAt, new Date()),
        scope ? eq(shareInvites.scope, scope) : undefined,
      ),
    );
}

function sharesQuery({ scope, status }: z.infer<typeof listQuerySchema>) {
  if (status === "accepted") return acceptedShares(scope);
  if (status === "pending") return pendingInvites(scope);
  return unionAll(acceptedShares(scope), pendingInvites(scope));
}

/**
 * Accepted shares and pending invites, newest first. Shows the scope only, not
 * which cards. Pending invites have no recipient email.
 */
const app = new Hono<AdminEnv>().get(
  "/",
  validator("query", listQuerySchema),
  async (c) => {
    const query = c.req.valid("query");
    const shares = sharesQuery(query).as("shares");

    const [rows, [totalRow]] = await Promise.all([
      db
        .select()
        .from(shares)
        .orderBy(desc(shares.createdAt), desc(shares.id))
        .limit(query.limit)
        .offset(query.offset),
      db.select({ total: count() }).from(shares),
    ]);

    return c.json({
      items: rows.map((row) => ({
        ...row,
        createdAt: row.createdAt.toISOString(),
      })),
      total: totalRow?.total ?? 0,
      limit: query.limit,
      offset: query.offset,
    });
  },
);

export default app;
