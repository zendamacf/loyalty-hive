import type {
  AdminBrandRequest,
  AdminShare,
  AdminStats,
  AdminUser,
  BrandRequestList,
  ShareList,
  UserList,
} from "../src/api";

export const ADMIN = { id: "admin-1", email: "admin@example.com" };

export function brandRequest(
  overrides: Partial<AdminBrandRequest> = {},
): AdminBrandRequest {
  return {
    id: "request-1",
    requestedName: "Coffee Club",
    url: "https://coffee.example.com",
    notes: "Near my office",
    status: "pending",
    brandId: null,
    createdAt: "2026-11-20T10:00:00.000Z",
    user: { id: "user-1", email: "user@example.com" },
    ...overrides,
  };
}

export function brandRequestList(
  items: AdminBrandRequest[],
  overrides: Partial<BrandRequestList> = {},
): BrandRequestList {
  return { items, total: items.length, limit: 50, offset: 0, ...overrides };
}

export function adminUser(overrides: Partial<AdminUser> = {}): AdminUser {
  return {
    id: "user-1",
    email: "user@example.com",
    createdAt: "2026-11-01T10:00:00.000Z",
    emailVerifiedAt: "2026-11-01T10:05:00.000Z",
    deletedAt: null,
    ...overrides,
  };
}

export function userList(
  items: AdminUser[],
  overrides: Partial<UserList> = {},
): UserList {
  return { items, total: items.length, limit: 50, offset: 0, ...overrides };
}

export function adminShare(overrides: Partial<AdminShare> = {}): AdminShare {
  return {
    id: "share-1",
    status: "accepted",
    scope: "card",
    ownerEmail: "owner@example.com",
    recipientEmail: "friend@example.com",
    createdAt: "2026-11-25T10:00:00.000Z",
    ...overrides,
  };
}

export function shareList(
  items: AdminShare[],
  overrides: Partial<ShareList> = {},
): ShareList {
  return { items, total: items.length, limit: 50, offset: 0, ...overrides };
}

export function adminStats(overrides: Partial<AdminStats> = {}): AdminStats {
  return {
    users: { total: 1284, verified: 1000, pendingDeletion: 3, withCards: 900 },
    cards: { total: 4000, branded: 3000, neverViewed: 250 },
    usage: { totalViews: 12900, activeUsers7d: 300, activeUsers30d: 640 },
    sharing: {
      cardShares: 40,
      accountShares: 12,
      usersSharing: 30,
      pendingInvites: 5,
    },
    topBrands: [{ id: "brand-1", name: "Coffee Club", cards: 120 }],
    weekly: [
      { weekStart: "2026-11-30", signups: 20, cardsAdded: 55 },
      { weekStart: "2026-12-07", signups: 8, cardsAdded: 21 },
    ],
    ...overrides,
  };
}
