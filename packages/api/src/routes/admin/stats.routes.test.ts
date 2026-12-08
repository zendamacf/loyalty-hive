import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { eq, inArray } from "drizzle-orm";

import {
  adminCookieHeaders,
  authBearerHeaders,
  createApiRouterApp,
  signTestAdminToken,
  signTestToken,
} from "../../../test/create-app";
import { db } from "../../db/client";
import {
  adminUsers,
  brands,
  cardShares,
  cards,
  cardViews,
  shareInvites,
  users,
} from "../../db/schema";
import { ADMIN_STATS_TOP_BRANDS, ADMIN_STATS_WEEKS } from "./stats.routes";

const app = createApiRouterApp();

const ADMIN_ID = "ad000000-0000-4000-8000-000000000501";
const OWNER_ID = "ad000000-0000-4000-8000-000000000511";
const VIEWER_ID = "ad000000-0000-4000-8000-000000000512";
const DELETED_ID = "ad000000-0000-4000-8000-000000000513";
const BRAND_ID = "ad000000-0000-4000-8000-000000000521";
const VIEWED_CARD_ID = "ad000000-0000-4000-8000-000000000531";
const USER_IDS = [OWNER_ID, VIEWER_ID, DELETED_ID];
/** More than any other test gives one brand, so the brand is in the top list. */
const BRAND_CARDS = 30;

const PATH = "/api/v1/admin/stats";

type Stats = {
  users: {
    total: number;
    verified: number;
    pendingDeletion: number;
    withCards: number;
  };
  cards: { total: number; branded: number; neverViewed: number };
  usage: { totalViews: number; activeUsers7d: number; activeUsers30d: number };
  sharing: {
    cardShares: number;
    accountShares: number;
    usersSharing: number;
    pendingInvites: number;
  };
  topBrands: { id: string; name: string; cards: number }[];
  weekly: { weekStart: string; signups: number; cardsAdded: number }[];
};

let adminHeaders: Record<string, string>;
/** Stats before this file adds its rows. Tests check the difference. */
let before: Stats;

async function getStats(headers = adminHeaders) {
  return app.request(PATH, { headers });
}

async function stats(): Promise<Stats> {
  const response = await getStats();
  expect(response.status).toBe(200);
  return (await response.json()) as Stats;
}

async function deleteRows() {
  await db.delete(users).where(inArray(users.id, USER_IDS));
  await db.delete(brands).where(eq(brands.id, BRAND_ID));
}

beforeAll(async () => {
  await db.delete(adminUsers).where(eq(adminUsers.id, ADMIN_ID));
  await db.insert(adminUsers).values({
    id: ADMIN_ID,
    email: "admin.stats@example.com",
    passwordHash: "not-used",
  });
  adminHeaders = adminCookieHeaders(await signTestAdminToken(ADMIN_ID));
  await deleteRows();

  before = await stats();

  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  await db.insert(users).values([
    {
      id: OWNER_ID,
      email: "admin-stats-owner@example.com",
      passwordHash: "x",
      emailVerifiedAt: new Date(),
    },
    {
      id: VIEWER_ID,
      email: "admin-stats-viewer@example.com",
      passwordHash: "x",
    },
    {
      id: DELETED_ID,
      email: "admin-stats-deleted@example.com",
      passwordHash: "x",
      deletedAt: new Date(),
    },
  ]);
  await db.insert(brands).values({
    id: BRAND_ID,
    name: "Admin Stats Brand",
    logoFile: "logo.png",
    backgroundColor: "#000000",
  });
  await db.insert(cards).values([
    {
      id: VIEWED_CARD_ID,
      userId: OWNER_ID,
      cardNumber: "secret-number",
      brandId: BRAND_ID,
    },
    ...Array.from({ length: BRAND_CARDS - 1 }, () => ({
      userId: OWNER_ID,
      cardNumber: "1",
      brandId: BRAND_ID,
    })),
    // Not counted: an unbranded card, a deleted card, and a card of a deleted user.
    { userId: OWNER_ID, cardNumber: "2" },
    { userId: OWNER_ID, cardNumber: "3", deletedAt: new Date() },
    { userId: DELETED_ID, cardNumber: "4", brandId: BRAND_ID },
  ]);
  await db.insert(cardViews).values([
    {
      cardId: VIEWED_CARD_ID,
      userId: OWNER_ID,
      viewCount: 5,
      lastViewedAt: new Date(now - day),
    },
    {
      cardId: VIEWED_CARD_ID,
      userId: VIEWER_ID,
      viewCount: 2,
      lastViewedAt: new Date(now - 10 * day),
    },
    // Not counted: a user that deleted the account.
    {
      cardId: VIEWED_CARD_ID,
      userId: DELETED_ID,
      viewCount: 4,
      lastViewedAt: new Date(now - day),
    },
  ]);
  await db.insert(cardShares).values({
    ownerId: OWNER_ID,
    recipientId: VIEWER_ID,
    scope: "account",
  });
  await db.insert(shareInvites).values([
    {
      ownerId: OWNER_ID,
      scope: "card",
      cardId: VIEWED_CARD_ID,
      recipientEmail: "admin-stats-invited@example.com",
      tokenHash: "admin-stats-pending",
      expiresAt: new Date(now + 7 * day),
    },
    {
      ownerId: OWNER_ID,
      scope: "card",
      cardId: VIEWED_CARD_ID,
      recipientEmail: "admin-stats-invited@example.com",
      tokenHash: "admin-stats-expired",
      expiresAt: new Date(now - day),
    },
  ]);
});

afterAll(async () => {
  await deleteRows();
});

describe("GET /api/v1/admin/stats", () => {
  it("returns 401 without an admin session or with an app user token", async () => {
    expect((await getStats({})).status).toBe(401);
    const userHeaders = authBearerHeaders(await signTestToken(OWNER_ID));
    expect((await getStats(userHeaders)).status).toBe(401);
  });

  it("counts users, cards, views and shares", async () => {
    const after = await stats();

    expect(after.users.total - before.users.total).toBe(2);
    expect(after.users.verified - before.users.verified).toBe(1);
    expect(after.users.pendingDeletion - before.users.pendingDeletion).toBe(1);
    expect(after.users.withCards - before.users.withCards).toBe(1);

    expect(after.cards.total - before.cards.total).toBe(BRAND_CARDS + 1);
    expect(after.cards.branded - before.cards.branded).toBe(BRAND_CARDS);
    expect(after.cards.neverViewed - before.cards.neverViewed).toBe(
      BRAND_CARDS,
    );

    expect(after.usage.totalViews - before.usage.totalViews).toBe(7);
    expect(after.usage.activeUsers7d - before.usage.activeUsers7d).toBe(1);
    expect(after.usage.activeUsers30d - before.usage.activeUsers30d).toBe(2);

    expect(after.sharing.cardShares - before.sharing.cardShares).toBe(0);
    expect(after.sharing.accountShares - before.sharing.accountShares).toBe(1);
    expect(after.sharing.usersSharing - before.sharing.usersSharing).toBe(1);
    expect(after.sharing.pendingInvites - before.sharing.pendingInvites).toBe(
      1,
    );
  });

  it("lists the top brands by active cards", async () => {
    const after = await stats();

    expect(after.topBrands.length).toBeLessThanOrEqual(ADMIN_STATS_TOP_BRANDS);
    expect(after.topBrands).toContainEqual({
      id: BRAND_ID,
      name: "Admin Stats Brand",
      cards: BRAND_CARDS,
    });
  });

  it("counts signups and cards added for each week, oldest first", async () => {
    const after = await stats();

    expect(after.weekly).toHaveLength(ADMIN_STATS_WEEKS);
    const starts = after.weekly.map((week) => week.weekStart);
    expect(starts).toEqual([...starts].sort());
    for (const start of starts) {
      expect(new Date(`${start}T00:00:00Z`).getUTCDay()).toBe(1);
    }

    const thisWeek = after.weekly.at(-1);
    const thisWeekBefore = before.weekly.at(-1);
    if (!thisWeek || !thisWeekBefore) throw new Error("No weeks");
    // Skip the check in the rare case that the week changed during the test.
    if (thisWeek.weekStart === thisWeekBefore.weekStart) {
      expect(thisWeek.signups - thisWeekBefore.signups).toBe(3);
      expect(thisWeek.cardsAdded - thisWeekBefore.cardsAdded).toBe(
        BRAND_CARDS + 3,
      );
    }
  });

  it("has no emails or card numbers", async () => {
    const body = JSON.stringify(await stats());
    expect(body).not.toContain("@example.com");
    expect(body).not.toContain("secret-number");
  });
});
