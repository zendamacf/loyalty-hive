import { beforeAll, describe, expect, it } from "bun:test";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  authBearerHeaders,
  createApiRouterApp,
  signTestToken,
} from "../../test/create-app";
import { upsertVerifiedTestUsers } from "../../test/upsert-test-users";
import { config } from "../common/config";
import { db } from "../db/client";
import { brands, cards, cardViews } from "../db/schema";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_USER_ID = "77777777-7777-4777-8777-777777777777";
const CARD_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_USER_CARD_ID = "88888888-8888-4888-8888-888888888888";
const BRAND_ID = "33333333-3333-4333-8333-333333333333";
const UNKNOWN_CARD_ID = "00000000-0000-4000-8000-000000000099";
const UNKNOWN_BRAND_ID = "99999999-9999-4999-8999-999999999999";
const SORT_CARD_ALPHA = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const SORT_CARD_ZEBRA = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const SORT_CARD_MOST_VIEWED = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const SORT_CARD_LEAST_VIEWED = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const SORT_CARD_RECENT = "11111111-1111-4111-8111-111111111112";
const SORT_CARD_OLDER = "22222222-2222-4222-8222-222222222223";
const SORT_CARD_NEVER_VIEWED = "33333333-3333-4333-8333-333333333334";

let app: ReturnType<typeof createApiRouterApp>;
let authToken: string;
let otherUserToken: string;

function relativeOrder(ids: string[], orderedIds: string[]) {
  const indices = orderedIds.map((id) => ids.indexOf(id));
  for (const index of indices) {
    expect(index).toBeGreaterThanOrEqual(0);
  }
  for (let i = 1; i < indices.length; i++) {
    expect(indices[i - 1]).toBeLessThan(indices[i]);
  }
}

/** Inserts or resets test cards. Also removes their view stats. */
async function upsertTestCard(
  values: typeof cards.$inferInsert | Array<typeof cards.$inferInsert>,
) {
  const rows = Array.isArray(values) ? values : [values];
  const ids = rows.flatMap((row) => (row.id ? [row.id] : []));
  if (ids.length > 0) {
    await db.delete(cardViews).where(inArray(cardViews.cardId, ids));
  }
  await db
    .insert(cards)
    .values(rows)
    .onConflictDoUpdate({
      target: cards.id,
      set: {
        userId: sql`excluded.user_id`,
        cardNumber: sql`excluded.card_number`,
        label: sql`excluded.label`,
        view: sql`excluded.view`,
        brandId: sql`excluded.brand_id`,
        brandRequestId: sql`excluded.brand_request_id`,
        deletedAt: sql`excluded.deleted_at`,
      },
    });
}

/** Sets the view stats of one user for one card. A count of 0 removes the row. */
async function setTestCardViews(
  cardId: string,
  viewCount: number,
  lastViewedAt = new Date(),
  userId = USER_ID,
) {
  await db
    .delete(cardViews)
    .where(and(eq(cardViews.cardId, cardId), eq(cardViews.userId, userId)));
  if (viewCount > 0) {
    await db
      .insert(cardViews)
      .values({ cardId, userId, viewCount, lastViewedAt });
  }
}

beforeAll(async () => {
  app = createApiRouterApp();
  authToken = await signTestToken(USER_ID);
  otherUserToken = await signTestToken(OTHER_USER_ID);

  await upsertVerifiedTestUsers([
    {
      id: USER_ID,
      email: "test.user@example.com",
      passwordHash: "hashed-password",
    },
    {
      id: OTHER_USER_ID,
      email: "other.user@example.com",
      passwordHash: "hashed-password",
    },
  ]);

  await db
    .insert(brands)
    .values({
      id: BRAND_ID,
      name: "Test Brand",
      logoFile: "testbrand.png",
      backgroundColor: "#000000",
    })
    .onConflictDoNothing();

  await upsertTestCard([
    {
      id: CARD_ID,
      userId: USER_ID,
      cardNumber: "4242424242424242",
      label: "Personal",
      view: "1D",
      brandId: BRAND_ID,
      viewCount: 0,
      lastViewedAt: null,
      deletedAt: null,
    },
    {
      id: OTHER_USER_CARD_ID,
      userId: OTHER_USER_ID,
      cardNumber: "1111222233334444",
      label: "Other",
      view: "1D",
      brandId: BRAND_ID,
      viewCount: 0,
      lastViewedAt: null,
      deletedAt: null,
    },
  ]);
});

describe("cards routes", () => {
  it("requires authentication for card routes", async () => {
    const response = await app.request("/api/v1/cards");

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: "You must be logged in to access this resource",
    });
  });

  it("returns the authenticated user's cards with enriched brand", async () => {
    const response = await app.request("/api/v1/cards", {
      headers: authBearerHeaders(authToken),
    });

    expect(response.status).toBe(200);
    const body = (await response.json()) as Array<{
      id: string;
      view: "1D" | "2D" | null;
      brand: {
        id: string;
        name: string;
        logoUrl: string;
        backgroundColor: string;
      } | null;
    }>;

    const card = body.find((c) => c.id === CARD_ID);
    expect(card).toMatchObject({
      id: CARD_ID,
      view: "1D",
      viewCount: 0,
      lastViewedAt: null,
      brand: {
        id: BRAND_ID,
        name: "Test Brand",
        logoUrl: `${config.server.fileStorageUrl}logos/testbrand.png`,
        backgroundColor: "#000000",
      },
    });
  });

  it("returns 400 when sort query param is invalid", async () => {
    const response = await app.request("/api/v1/cards?sort=by_popularity", {
      headers: authBearerHeaders(authToken),
    });

    expect(response.status).toBe(400);
  });

  it("returns 400 when order query param is invalid", async () => {
    const response = await app.request("/api/v1/cards?order=upward", {
      headers: authBearerHeaders(authToken),
    });

    expect(response.status).toBe(400);
  });

  it("sorts cards alphabetically by default", async () => {
    await db
      .insert(cards)
      .values([
        {
          id: SORT_CARD_ZEBRA,
          userId: USER_ID,
          cardNumber: "sort-zebra",
          label: "Zebra Club",
        },
        {
          id: SORT_CARD_ALPHA,
          userId: USER_ID,
          cardNumber: "sort-alpha",
          label: "Alpha Rewards",
        },
      ])
      .onConflictDoUpdate({
        target: cards.id,
        set: {
          userId: sql`excluded.user_id`,
          label: sql`excluded.label`,
          brandId: sql`excluded.brand_id`,
        },
      });

    const response = await app.request("/api/v1/cards", {
      headers: authBearerHeaders(authToken),
    });

    expect(response.status).toBe(200);
    const ids = ((await response.json()) as Array<{ id: string }>).map(
      (card) => card.id,
    );
    relativeOrder(ids, [SORT_CARD_ALPHA, CARD_ID, SORT_CARD_ZEBRA]);
  });

  it("sorts cards alphabetically in descending order when requested", async () => {
    const response = await app.request(
      "/api/v1/cards?sort=alphabetical&order=desc",
      {
        headers: authBearerHeaders(authToken),
      },
    );

    expect(response.status).toBe(200);
    const ids = ((await response.json()) as Array<{ id: string }>).map(
      (card) => card.id,
    );
    relativeOrder(ids, [SORT_CARD_ZEBRA, CARD_ID, SORT_CARD_ALPHA]);
  });

  it("sorts cards by most viewed", async () => {
    await upsertTestCard([
      {
        id: SORT_CARD_LEAST_VIEWED,
        userId: USER_ID,
        cardNumber: "sort-least",
        label: "Least viewed",
      },
      {
        id: SORT_CARD_MOST_VIEWED,
        userId: USER_ID,
        cardNumber: "sort-most",
        label: "Most viewed",
      },
    ]);
    await setTestCardViews(SORT_CARD_LEAST_VIEWED, 1);
    await setTestCardViews(SORT_CARD_MOST_VIEWED, 99);

    const response = await app.request("/api/v1/cards?sort=most_viewed", {
      headers: authBearerHeaders(authToken),
    });

    expect(response.status).toBe(200);
    const ids = ((await response.json()) as Array<{ id: string }>).map(
      (card) => card.id,
    );
    relativeOrder(ids, [SORT_CARD_MOST_VIEWED, SORT_CARD_LEAST_VIEWED]);
  });

  it("sorts cards by least viewed when most_viewed uses ascending order", async () => {
    const response = await app.request(
      "/api/v1/cards?sort=most_viewed&order=asc",
      { headers: authBearerHeaders(authToken) },
    );

    expect(response.status).toBe(200);
    const ids = ((await response.json()) as Array<{ id: string }>).map(
      (card) => card.id,
    );
    relativeOrder(ids, [SORT_CARD_LEAST_VIEWED, SORT_CARD_MOST_VIEWED]);
  });

  it("sorts cards by last viewed with never-viewed cards last", async () => {
    await upsertTestCard([
      {
        id: SORT_CARD_OLDER,
        userId: USER_ID,
        cardNumber: "sort-older",
        label: "Older view",
      },
      {
        id: SORT_CARD_RECENT,
        userId: USER_ID,
        cardNumber: "sort-recent",
        label: "Recent view",
      },
      {
        id: SORT_CARD_NEVER_VIEWED,
        userId: USER_ID,
        cardNumber: "sort-never",
        label: "Never viewed",
      },
    ]);
    await setTestCardViews(
      SORT_CARD_OLDER,
      1,
      new Date("2024-01-01T00:00:00.000Z"),
    );
    await setTestCardViews(
      SORT_CARD_RECENT,
      1,
      new Date("2025-06-01T00:00:00.000Z"),
    );

    const response = await app.request("/api/v1/cards?sort=last_viewed", {
      headers: authBearerHeaders(authToken),
    });

    expect(response.status).toBe(200);
    const ids = ((await response.json()) as Array<{ id: string }>).map(
      (card) => card.id,
    );
    relativeOrder(ids, [
      SORT_CARD_RECENT,
      SORT_CARD_OLDER,
      SORT_CARD_NEVER_VIEWED,
    ]);
  });

  it("sorts cards by oldest viewed first when last_viewed uses ascending order", async () => {
    const response = await app.request(
      "/api/v1/cards?sort=last_viewed&order=asc",
      { headers: authBearerHeaders(authToken) },
    );

    expect(response.status).toBe(200);
    const ids = ((await response.json()) as Array<{ id: string }>).map(
      (card) => card.id,
    );
    relativeOrder(ids, [
      SORT_CARD_OLDER,
      SORT_CARD_RECENT,
      SORT_CARD_NEVER_VIEWED,
    ]);
  });

  it("returns 400 when request body fails cardWriteSchema validation", async () => {
    const response = await app.request("/api/v1/cards", {
      method: "POST",
      headers: {
        ...authBearerHeaders(authToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        cardNumber: "1234",
        brandId: "not-a-uuid",
      }),
    });

    expect(response.status).toBe(400);
  });

  it("returns 400 when card id path param fails idParamSchema validation", async () => {
    const response = await app.request("/api/v1/cards/not-a-uuid", {
      headers: authBearerHeaders(authToken),
    });

    expect(response.status).toBe(400);
  });

  it("returns a card by id with enriched brand and view", async () => {
    const response = await app.request(`/api/v1/cards/${CARD_ID}`, {
      headers: authBearerHeaders(authToken),
    });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({
      id: CARD_ID,
      userId: USER_ID,
      cardNumber: "4242424242424242",
      label: "Personal",
      view: "1D",
      viewCount: 0,
      lastViewedAt: null,
      brand: {
        id: BRAND_ID,
        name: "Test Brand",
        logoUrl: `${config.server.fileStorageUrl}logos/testbrand.png`,
        backgroundColor: "#000000",
      },
    });
    expect(body.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("returns viewCount and lastViewedAt when the card has been viewed", async () => {
    const viewedCardId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const lastViewedAt = new Date("2025-06-15T10:30:00.000Z");

    await upsertTestCard({
      id: viewedCardId,
      userId: USER_ID,
      cardNumber: "viewed-card-1234",
      label: "Viewed",
      view: "2D",
      brandId: BRAND_ID,
    });
    await setTestCardViews(viewedCardId, 3, lastViewedAt);

    const response = await app.request(`/api/v1/cards/${viewedCardId}`, {
      headers: authBearerHeaders(authToken),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      id: viewedCardId,
      viewCount: 3,
      lastViewedAt: lastViewedAt.toISOString(),
    });
  });

  it("returns 404 when card id does not exist", async () => {
    const response = await app.request(`/api/v1/cards/${UNKNOWN_CARD_ID}`, {
      headers: authBearerHeaders(authToken),
    });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Card not found" });
  });

  it("returns 404 when accessing another user's card", async () => {
    const response = await app.request(`/api/v1/cards/${OTHER_USER_CARD_ID}`, {
      headers: authBearerHeaders(authToken),
    });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Card not found" });
  });

  it("updates a card's label and view", async () => {
    await db
      .update(cards)
      .set({ label: "Personal", view: "1D" })
      .where(eq(cards.id, CARD_ID));

    const response = await app.request(`/api/v1/cards/${CARD_ID}`, {
      method: "PATCH",
      headers: {
        ...authBearerHeaders(authToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ label: "Updated", view: "2D" }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      id: CARD_ID,
      label: "Updated",
      view: "2D",
      cardNumber: "4242424242424242",
      brand: { id: BRAND_ID },
    });
  });

  it("updates only the fields provided in the patch body", async () => {
    await db
      .update(cards)
      .set({ label: "Before", view: "1D" })
      .where(eq(cards.id, CARD_ID));

    const response = await app.request(`/api/v1/cards/${CARD_ID}`, {
      method: "PATCH",
      headers: {
        ...authBearerHeaders(authToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ label: "Label only" }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      id: CARD_ID,
      label: "Label only",
      view: "1D",
    });
  });

  it("returns 404 when updating a non-existent card", async () => {
    const response = await app.request(`/api/v1/cards/${UNKNOWN_CARD_ID}`, {
      method: "PATCH",
      headers: {
        ...authBearerHeaders(authToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ label: "Nope" }),
    });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Card not found" });
  });

  it("returns 404 when updating another user's card", async () => {
    const response = await app.request(`/api/v1/cards/${OTHER_USER_CARD_ID}`, {
      method: "PATCH",
      headers: {
        ...authBearerHeaders(authToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ label: "Stolen" }),
    });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Card not found" });
  });

  it("logs a view by incrementing viewCount and setting lastViewedAt", async () => {
    await setTestCardViews(CARD_ID, 0);

    const response = await app.request(`/api/v1/cards/${CARD_ID}/view`, {
      method: "POST",
      headers: authBearerHeaders(authToken),
    });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({
      id: CARD_ID,
      viewCount: 1,
    });
    expect(body.lastViewedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const secondResponse = await app.request(`/api/v1/cards/${CARD_ID}/view`, {
      method: "POST",
      headers: authBearerHeaders(authToken),
    });

    expect(secondResponse.status).toBe(200);
    expect(await secondResponse.json()).toMatchObject({
      id: CARD_ID,
      viewCount: 2,
    });
  });

  it("keeps view stats separate for each user", async () => {
    await setTestCardViews(CARD_ID, 5);
    await setTestCardViews(CARD_ID, 2, new Date(), OTHER_USER_ID);

    const response = await app.request(`/api/v1/cards/${CARD_ID}/view`, {
      method: "POST",
      headers: authBearerHeaders(authToken),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ viewCount: 6 });
    const [otherStats] = await db
      .select({ viewCount: cardViews.viewCount })
      .from(cardViews)
      .where(
        and(eq(cardViews.cardId, CARD_ID), eq(cardViews.userId, OTHER_USER_ID)),
      );
    expect(otherStats?.viewCount).toBe(2);
  });

  it("returns 404 when logging a view for a non-existent card", async () => {
    const response = await app.request(
      `/api/v1/cards/${UNKNOWN_CARD_ID}/view`,
      {
        method: "POST",
        headers: authBearerHeaders(authToken),
      },
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Card not found" });
  });

  it("returns 404 when logging a view for another user's card", async () => {
    const response = await app.request(
      `/api/v1/cards/${OTHER_USER_CARD_ID}/view`,
      {
        method: "POST",
        headers: authBearerHeaders(authToken),
      },
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Card not found" });
  });

  it("creates a card without brandId and returns brand null", async () => {
    const response = await app.request("/api/v1/cards", {
      method: "POST",
      headers: {
        ...authBearerHeaders(authToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        cardNumber: "9999888877776666",
        label: "No brand",
      }),
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      userId: USER_ID,
      cardNumber: "9999888877776666",
      label: "No brand",
      viewCount: 0,
      lastViewedAt: null,
      brand: null,
    });
  });

  it("creates a card with brand and returns nested brand with logoUrl", async () => {
    const response = await app.request("/api/v1/cards", {
      method: "POST",
      headers: {
        ...authBearerHeaders(authToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        cardNumber: "5555555555554444",
        label: "Work",
        brandId: BRAND_ID,
      }),
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      userId: USER_ID,
      cardNumber: "5555555555554444",
      label: "Work",
      viewCount: 0,
      lastViewedAt: null,
      brand: {
        id: BRAND_ID,
        name: "Test Brand",
        logoUrl: `${config.server.fileStorageUrl}logos/testbrand.png`,
        backgroundColor: "#000000",
      },
    });
  });

  it("returns 400 when brandId does not exist on create", async () => {
    const response = await app.request("/api/v1/cards", {
      method: "POST",
      headers: {
        ...authBearerHeaders(authToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        cardNumber: "1234567890123456",
        brandId: UNKNOWN_BRAND_ID,
      }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "Referenced brandId or brandRequestId does not exist",
    });
  });

  it("returns 400 for an empty card number", async () => {
    const response = await app.request("/api/v1/cards", {
      method: "POST",
      headers: {
        ...authBearerHeaders(authToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ cardNumber: "" }),
    });

    expect(response.status).toBe(400);
  });

  it("creates a custom card linked to a brand request", async () => {
    const suffix = crypto.randomUUID();
    const requestResponse = await app.request("/api/v1/brand-requests", {
      method: "POST",
      headers: {
        ...authBearerHeaders(authToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        requestedName: `Linked Brand Card Test ${suffix}`,
        url: "https://example.com/linked-brand-card-test",
      }),
    });

    expect([200, 201]).toContain(requestResponse.status);
    const requestBody = (await requestResponse.json()) as { id: string };

    const response = await app.request("/api/v1/cards", {
      method: "POST",
      headers: {
        ...authBearerHeaders(authToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        cardNumber: "7777666655554444",
        brandRequestId: requestBody.id,
      }),
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      userId: USER_ID,
      cardNumber: "7777666655554444",
      label: `Linked Brand Card Test ${suffix}`,
      brand: null,
    });
  });

  it("rejects linking both brandId and brandRequestId", async () => {
    const requestResponse = await app.request("/api/v1/brand-requests", {
      method: "POST",
      headers: {
        ...authBearerHeaders(authToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        requestedName: "Both IDs Brand",
        url: "https://example.com/both-ids",
      }),
    });
    const requestBody = (await requestResponse.json()) as { id: string };

    const response = await app.request("/api/v1/cards", {
      method: "POST",
      headers: {
        ...authBearerHeaders(authToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        cardNumber: "1111222233334444",
        brandId: BRAND_ID,
        brandRequestId: requestBody.id,
      }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "brandId and brandRequestId cannot both be set",
    });
  });

  it("rejects linking a brand request that is already linked to a card", async () => {
    const suffix = crypto.randomUUID();
    const requestResponse = await app.request("/api/v1/brand-requests", {
      method: "POST",
      headers: {
        ...authBearerHeaders(authToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        requestedName: `Duplicate Link Brand Test ${suffix}`,
        url: "https://example.com/duplicate-link-brand-test",
      }),
    });
    const requestBody = (await requestResponse.json()) as { id: string };

    const firstLink = await app.request("/api/v1/cards", {
      method: "POST",
      headers: {
        ...authBearerHeaders(authToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        cardNumber: "4444333322221111",
        brandRequestId: requestBody.id,
      }),
    });
    expect(firstLink.status).toBe(201);

    const secondLink = await app.request("/api/v1/cards", {
      method: "POST",
      headers: {
        ...authBearerHeaders(authToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        cardNumber: "8888777766665555",
        brandRequestId: requestBody.id,
      }),
    });

    expect(secondLink.status).toBe(409);
    expect(await secondLink.json()).toEqual({
      error: "Brand request is already linked to a card",
    });
  });

  it("links a brand request again after its card is deleted", async () => {
    const suffix = crypto.randomUUID();
    const requestResponse = await app.request("/api/v1/brand-requests", {
      method: "POST",
      headers: {
        ...authBearerHeaders(authToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        requestedName: `Relink Brand Test ${suffix}`,
        url: "https://example.com/relink-brand-test",
      }),
    });
    const requestBody = (await requestResponse.json()) as { id: string };

    const createLinkedCard = () =>
      app.request("/api/v1/cards", {
        method: "POST",
        headers: {
          ...authBearerHeaders(authToken),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          cardNumber: "5555666677778888",
          brandRequestId: requestBody.id,
        }),
      });

    const first = await createLinkedCard();
    expect(first.status).toBe(201);
    const { id } = (await first.json()) as { id: string };

    const deleted = await app.request(`/api/v1/cards/${id}`, {
      method: "DELETE",
      headers: authBearerHeaders(authToken),
    });
    expect(deleted.status).toBe(204);

    expect((await createLinkedCard()).status).toBe(201);
  });

  it("returns 400 when brandRequestId does not exist", async () => {
    const response = await app.request("/api/v1/cards", {
      method: "POST",
      headers: {
        ...authBearerHeaders(authToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        cardNumber: "1212121212121212",
        brandRequestId: UNKNOWN_BRAND_ID,
      }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "Brand request not found or not eligible",
    });
  });

  it("returns 400 when brandRequestId belongs to another user", async () => {
    const requestResponse = await app.request("/api/v1/brand-requests", {
      method: "POST",
      headers: {
        ...authBearerHeaders(otherUserToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        requestedName: `Other User Brand ${crypto.randomUUID()}`,
        url: "https://example.com/other-user-brand",
      }),
    });
    const requestBody = (await requestResponse.json()) as { id: string };

    const response = await app.request("/api/v1/cards", {
      method: "POST",
      headers: {
        ...authBearerHeaders(authToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        cardNumber: "1313131313131313",
        brandRequestId: requestBody.id,
      }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "Brand request not found or not eligible",
    });
  });

  it("returns 404 on delete for non-existent card", async () => {
    const response = await app.request(`/api/v1/cards/${UNKNOWN_CARD_ID}`, {
      method: "DELETE",
      headers: authBearerHeaders(authToken),
    });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Card not found" });
  });

  it("soft-deletes a card so it no longer appears in list or get", async () => {
    const deleteCardId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaac";

    await upsertTestCard({
      id: deleteCardId,
      userId: USER_ID,
      cardNumber: "soft-delete-me",
      label: "Gone Soon",
      view: "1D",
      brandId: BRAND_ID,
      deletedAt: null,
    });

    const deleteResponse = await app.request(`/api/v1/cards/${deleteCardId}`, {
      method: "DELETE",
      headers: authBearerHeaders(authToken),
    });

    expect(deleteResponse.status).toBe(204);

    const listResponse = await app.request("/api/v1/cards", {
      headers: authBearerHeaders(authToken),
    });
    expect(listResponse.status).toBe(200);
    const listBody = (await listResponse.json()) as Array<{ id: string }>;
    expect(listBody.some((c) => c.id === deleteCardId)).toBe(false);

    const getResponse = await app.request(`/api/v1/cards/${deleteCardId}`, {
      headers: authBearerHeaders(authToken),
    });
    expect(getResponse.status).toBe(404);

    const [row] = await db
      .select()
      .from(cards)
      .where(eq(cards.id, deleteCardId))
      .limit(1);
    expect(row?.deletedAt).toBeInstanceOf(Date);
  });

  it("returns 404 when deleting an already soft-deleted card", async () => {
    const deleteCardId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaad";

    await upsertTestCard({
      id: deleteCardId,
      userId: USER_ID,
      cardNumber: "already-gone",
      deletedAt: new Date(),
    });

    const response = await app.request(`/api/v1/cards/${deleteCardId}`, {
      method: "DELETE",
      headers: authBearerHeaders(authToken),
    });

    expect(response.status).toBe(404);
  });

  it("deletes a card and allows creating another", async () => {
    const deleteCardId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";

    await upsertTestCard({
      id: deleteCardId,
      userId: USER_ID,
      cardNumber: "delete-me-424242424242",
      label: "Disposable",
      view: "1D",
      brandId: BRAND_ID,
      deletedAt: null,
    });

    const deleteResponse = await app.request(`/api/v1/cards/${deleteCardId}`, {
      method: "DELETE",
      headers: authBearerHeaders(authToken),
    });

    expect(deleteResponse.status).toBe(204);

    const createResponse = await app.request("/api/v1/cards", {
      method: "POST",
      headers: {
        ...authBearerHeaders(authToken),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        cardNumber: "recreated-after-delete",
        label: "Recreated",
        view: "1D",
        brandId: BRAND_ID,
      }),
    });

    expect(createResponse.status).toBe(201);
    const created = await createResponse.json();
    expect(created).toMatchObject({
      userId: USER_ID,
      cardNumber: "recreated-after-delete",
      label: "Recreated",
      view: "1D",
      viewCount: 0,
      lastViewedAt: null,
      brand: { id: BRAND_ID },
    });

    const persisted = await db
      .select()
      .from(cards)
      .where(eq(cards.id, created.id))
      .limit(1);
    expect(persisted[0]).toMatchObject({
      userId: USER_ID,
      cardNumber: "recreated-after-delete",
      label: "Recreated",
      view: "1D",
      brandId: BRAND_ID,
    });
  });

  it("other user cannot delete another user's card", async () => {
    const response = await app.request(`/api/v1/cards/${CARD_ID}`, {
      method: "DELETE",
      headers: authBearerHeaders(otherUserToken),
    });

    expect(response.status).toBe(404);
  });
});
