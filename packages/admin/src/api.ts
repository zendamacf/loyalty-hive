/** Client for the admin API (`/api/v1/admin`). The session is an httpOnly cookie. */

const BASE = "/api/v1/admin";

export type Admin = { id: string; email: string };

/** One page of an admin list. */
export type Page<T> = {
  items: T[];
  total: number;
  limit: number;
  offset: number;
};

export type PageParams = { limit: number; offset: number };

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

let unauthorizedHandler: (() => void) | null = null;

/**
 * Called on every 401, so an ended session goes back to the login page from
 * any request. Returns a function that removes the handler.
 */
export function setUnauthorizedHandler(handler: () => void): () => void {
  unauthorizedHandler = handler;
  return () => {
    if (unauthorizedHandler === handler) unauthorizedHandler = null;
  };
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as { error?: unknown };
      if (typeof body.error === "string") message = body.error;
    } catch {
      // Not JSON. Keep the default message.
    }
    if (response.status === 401) unauthorizedHandler?.();
    throw new ApiError(response.status, message);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** `path?query`. Undefined and empty values are left out, so "" means no filter. */
function withQuery(
  path: string,
  params: Record<string, string | number | boolean | undefined>,
): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") query.set(key, String(value));
  }
  return `${path}?${query}`;
}

export function getMe(): Promise<Admin> {
  return request<Admin>("/auth/me");
}

export function login(email: string, password: string): Promise<Admin> {
  return request<Admin>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function logout(): Promise<void> {
  return request<void>("/auth/logout", { method: "POST" });
}

export type BrandRequestStatus = "pending" | "approved" | "rejected";

export type AdminBrandRequest = {
  id: string;
  requestedName: string;
  url: string;
  notes: string | null;
  status: BrandRequestStatus;
  brandId: string | null;
  createdAt: string;
  user: { id: string; email: string };
};

export type BrandRequestFilters = { status?: BrandRequestStatus | "" };

export function listBrandRequests(
  params: BrandRequestFilters & PageParams,
): Promise<Page<AdminBrandRequest>> {
  return request(withQuery("/brand-requests", params));
}

export type AdminUser = {
  id: string;
  email: string;
  createdAt: string;
  emailVerifiedAt: string | null;
  /** Set when the user deleted the account. The account is removed after the grace period. */
  deletedAt: string | null;
};

export type UserStatus = "active" | "pending_deletion";

export type UserFilters = {
  search?: string;
  status?: UserStatus | "";
  /** As sent in the query, so it can come straight from a select. */
  verified?: "true" | "false" | "";
};

export function listUsers(
  params: UserFilters & PageParams,
): Promise<Page<AdminUser>> {
  return request(withQuery("/users", params));
}

export type ShareScope = "card" | "account";

/** `pending` is an invite that is not accepted, cancelled or expired. */
export type ShareStatus = "accepted" | "pending";

/** A share or a pending invite. `card` is one card, `account` is all cards of the owner. */
export type AdminShare = {
  id: string;
  status: ShareStatus;
  scope: ShareScope;
  ownerEmail: string;
  /** Null for a pending invite: the email can belong to someone with no account. */
  recipientEmail: string | null;
  createdAt: string;
};

export type ShareFilters = {
  scope?: ShareScope | "";
  status?: ShareStatus | "";
};

export function listShares(
  params: ShareFilters & PageParams,
): Promise<Page<AdminShare>> {
  return request(withQuery("/shares", params));
}

/** Totals for the dashboard. Active means not deleted. */
export type AdminStats = {
  users: {
    /** Users that did not delete the account. */
    total: number;
    verified: number;
    pendingDeletion: number;
    /** Users with at least one active card. */
    withCards: number;
  };
  cards: { total: number; branded: number; neverViewed: number };
  usage: {
    totalViews: number;
    /** Users that opened a card in the last 7 or 30 days. */
    activeUsers7d: number;
    activeUsers30d: number;
  };
  sharing: {
    cardShares: number;
    accountShares: number;
    usersSharing: number;
    pendingInvites: number;
  };
  topBrands: { id: string; name: string; cards: number }[];
  /** Oldest first. `weekStart` is a Monday, `YYYY-MM-DD`. */
  weekly: { weekStart: string; signups: number; cardsAdded: number }[];
};

export function getStats(): Promise<AdminStats> {
  return request<AdminStats>("/stats");
}
