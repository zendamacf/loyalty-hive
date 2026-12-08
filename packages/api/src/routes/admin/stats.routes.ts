import {
  type AnyColumn,
  and,
  count,
  countDistinct,
  desc,
  eq,
  gt,
  isNotNull,
  isNull,
  type SQL,
  sql,
  sum,
} from "drizzle-orm";
import { Hono } from "hono";

import { DAY_MS } from "../../common/constants.js";
import { db } from "../../db/client.js";
import {
  brands,
  cardShares,
  cards,
  cardViews,
  shareInvites,
  users,
} from "../../db/schema.js";
import type { AdminEnv } from "../../middleware/admin-auth.middleware.js";

/** Number of weeks in `weekly`, the current week included. */
export const ADMIN_STATS_WEEKS = 8;
export const ADMIN_STATS_TOP_BRANDS = 5;

/** `count(*) filter (where …)` as a number. */
function countWhere(condition: SQL | undefined): SQL<number> {
  return sql<number>`count(*) filter (where ${condition})`.mapWith(Number);
}

/** `count(distinct column) filter (where …)` as a number. */
function countDistinctWhere(column: AnyColumn, condition: SQL): SQL<number> {
  return sql<number>`count(distinct ${column}) filter (where ${condition})`.mapWith(
    Number,
  );
}

/** Cards that are not deleted, of users that are not deleted. */
const activeCard = and(isNull(cards.deletedAt), isNull(users.deletedAt));

function userStats() {
  return db
    .select({
      total: countWhere(isNull(users.deletedAt)),
      verified: countWhere(
        and(isNull(users.deletedAt), isNotNull(users.emailVerifiedAt)),
      ),
      pendingDeletion: countWhere(isNotNull(users.deletedAt)),
    })
    .from(users);
}

function cardStats() {
  return db
    .select({
      total: count(),
      branded: countWhere(isNotNull(cards.brandId)),
      neverViewed: countWhere(
        sql`not exists (select 1 from ${cardViews} where ${cardViews.cardId} = ${cards.id})`,
      ),
      usersWithCards: countDistinct(cards.userId),
    })
    .from(cards)
    .innerJoin(users, eq(users.id, cards.userId))
    .where(activeCard);
}

/**
 * A user is active when they opened a card in the period. Share recipients
 * count too. Users that deleted the account do not, like in the user total.
 */
function usageStats(now: Date) {
  const since = (days: number) =>
    gt(cardViews.lastViewedAt, new Date(now.getTime() - days * DAY_MS));
  return db
    .select({
      totalViews: sql<number>`coalesce(${sum(cardViews.viewCount)}, 0)`.mapWith(
        Number,
      ),
      activeUsers7d: countDistinctWhere(cardViews.userId, since(7)),
      activeUsers30d: countDistinctWhere(cardViews.userId, since(30)),
    })
    .from(cardViews)
    .innerJoin(
      users,
      and(eq(users.id, cardViews.userId), isNull(users.deletedAt)),
    );
}

function shareStats() {
  return db
    .select({
      cardShares: countWhere(eq(cardShares.scope, "card")),
      accountShares: countWhere(eq(cardShares.scope, "account")),
      usersSharing: countDistinct(cardShares.ownerId),
    })
    .from(cardShares);
}

function pendingInviteCount(now: Date) {
  return db
    .select({ total: count() })
    .from(shareInvites)
    .where(
      and(eq(shareInvites.status, "pending"), gt(shareInvites.expiresAt, now)),
    );
}

function topBrands() {
  return db
    .select({ id: brands.id, name: brands.name, cards: count() })
    .from(cards)
    .innerJoin(users, eq(users.id, cards.userId))
    .innerJoin(brands, eq(brands.id, cards.brandId))
    .where(activeCard)
    .groupBy(brands.id)
    .orderBy(desc(count()), brands.name)
    .limit(ADMIN_STATS_TOP_BRANDS);
}

/**
 * Signups and cards added in each of the last weeks, oldest first. Weeks start
 * on Monday. Rows that were deleted later still count.
 */
function weekly() {
  const weeks = sql`generate_series(
    date_trunc('week', localtimestamp) - ${`${ADMIN_STATS_WEEKS - 1} weeks`}::interval,
    date_trunc('week', localtimestamp),
    interval '1 week'
  ) as weeks(start)`;
  const countInWeek = (column: AnyColumn) =>
    sql<number>`(select count(*) from ${column.table} where ${column} >= weeks.start and ${column} < weeks.start + interval '1 week')`.mapWith(
      Number,
    );
  return db
    .select({
      weekStart: sql<string>`to_char(weeks.start, 'YYYY-MM-DD')`,
      signups: countInWeek(users.createdAt),
      cardsAdded: countInWeek(cards.createdAt),
    })
    .from(weeks)
    .orderBy(sql`weeks.start`);
}

/** Totals for the admin dashboard. Has no emails or card data. */
const app = new Hono<AdminEnv>().get("/", async (c) => {
  const now = new Date();
  // Aggregates with no GROUP BY always return one row.
  const [
    [userRow],
    [cardRow],
    [usageRow],
    [shareRow],
    [inviteRow],
    topBrandRows,
    weekRows,
  ] = await Promise.all([
    userStats(),
    cardStats(),
    usageStats(now),
    shareStats(),
    pendingInviteCount(now),
    topBrands(),
    weekly(),
  ]);
  if (!userRow || !cardRow || !usageRow || !shareRow || !inviteRow) {
    throw new Error("Stats query returned no row");
  }
  const { usersWithCards, ...cardTotals } = cardRow;

  return c.json({
    users: { ...userRow, withCards: usersWithCards },
    cards: cardTotals,
    usage: usageRow,
    sharing: { ...shareRow, pendingInvites: inviteRow.total },
    topBrands: topBrandRows,
    weekly: weekRows,
  });
});

export default app;
