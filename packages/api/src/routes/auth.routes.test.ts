import { beforeAll, describe, expect, it } from "bun:test";
import { randomUUID } from "node:crypto";

import { compare as bcryptCompare, hash as bcryptHash } from "bcryptjs";
import { eq } from "drizzle-orm";
import { sign, verify } from "hono/jwt";
import {
  apiKeyHeaders,
  authBearerHeaders,
  createApiRouterApp,
  signTestToken,
} from "../../test/create-app";
import { config } from "../common/config";
import { BCRYPT_COST } from "../common/constants";
import { assignVerificationTokenToUser } from "../common/email-verification";
import { INVALID_VERIFICATION_TOKEN_MESSAGE } from "../common/error";
import { db } from "../db/client";
import { lower, users } from "../db/schema";

/** Dedicated id — do not reuse other route suites' fixture user ids. */
const AUTH_USER_ID = "a0000000-0000-4000-8000-000000000001";
const TEST_EMAIL = "auth.test@example.com";
const TEST_PASSWORD = "correct-horse-battery-staple";
/** Meets signup password policy (existing test user password is grandfathered on login). */
const VALID_SIGNUP_PASSWORD = "ValidPass1234";

let app: ReturnType<typeof createApiRouterApp>;

beforeAll(async () => {
  app = createApiRouterApp();

  const passwordHash = await bcryptHash(TEST_PASSWORD, BCRYPT_COST);

  // Shared CI DB: other suites may have claimed the same uuid or left stray rows
  // for this email from a partial run.
  await db.delete(users).where(eq(lower(users.email), TEST_EMAIL));

  await db
    .insert(users)
    .values({
      id: AUTH_USER_ID,
      email: TEST_EMAIL,
      passwordHash,
      emailVerifiedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: users.id,
      set: {
        email: TEST_EMAIL,
        passwordHash,
        emailVerifiedAt: new Date(),
      },
    });
});

describe("auth routes", () => {
  it("returns 401 when API key header is missing", async () => {
    const response = await app.request("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: TEST_EMAIL,
        password: TEST_PASSWORD,
      }),
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: "API key is required",
    });
  });

  it("returns 403 when API key is invalid", async () => {
    const response = await app.request("/api/v1/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": "wrong-key",
      },
      body: JSON.stringify({
        email: TEST_EMAIL,
        password: TEST_PASSWORD,
      }),
    });

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: "Invalid API key",
    });
  });

  it("returns 401 with error message for wrong password", async () => {
    const response = await app.request("/api/v1/auth/login", {
      method: "POST",
      headers: apiKeyHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        email: TEST_EMAIL,
        password: "wrong-password",
      }),
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: "Invalid email or password",
    });
  });

  it("returns 401 for unknown email", async () => {
    const response = await app.request("/api/v1/auth/login", {
      method: "POST",
      headers: apiKeyHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        email: "nobody@example.com",
        password: TEST_PASSWORD,
      }),
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: "Invalid email or password",
    });
  });

  it("returns a JWT for valid credentials", async () => {
    const response = await app.request("/api/v1/auth/login", {
      method: "POST",
      headers: apiKeyHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        email: TEST_EMAIL,
        password: TEST_PASSWORD,
      }),
    });

    expect(response.status).toBe(200);
    const body = (await response.json()) as { token: string };
    expect(body.token).toBeString();

    const payload = await verify(body.token, config.jwt.accessSecret, "HS256");
    expect(payload.sub).toBe(AUTH_USER_ID);
    expect(payload.iat).toBeNumber();
    expect(payload.exp).toBeNumber();
    expect(payload.exp).toBeGreaterThan(payload.iat as number);
  });

  it("logs in with different email casing and surrounding whitespace", async () => {
    const response = await app.request("/api/v1/auth/login", {
      method: "POST",
      headers: apiKeyHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        email: `  ${TEST_EMAIL.toUpperCase()}  `,
        password: TEST_PASSWORD,
      }),
    });

    expect(response.status).toBe(200);
    const body = (await response.json()) as { token: string };
    const payload = await verify(body.token, config.jwt.accessSecret, "HS256");
    expect(payload.sub).toBe(AUTH_USER_ID);
  });

  it("returns 400 for invalid email on login", async () => {
    const response = await app.request("/api/v1/auth/login", {
      method: "POST",
      headers: apiKeyHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        email: "not-an-email",
        password: TEST_PASSWORD,
      }),
    });

    expect(response.status).toBe(400);
  });

  it("returns 400 for empty password on login", async () => {
    const response = await app.request("/api/v1/auth/login", {
      method: "POST",
      headers: apiKeyHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        email: TEST_EMAIL,
        password: "",
      }),
    });

    expect(response.status).toBe(400);
  });

  it("returns 400 for malformed JSON on login", async () => {
    const response = await app.request("/api/v1/auth/login", {
      method: "POST",
      headers: apiKeyHeaders({ "Content-Type": "application/json" }),
      body: "{",
    });

    expect(response.status).toBe(400);
  });

  it("creates a user and stores a bcrypt password hash", async () => {
    const email = `new.user.${randomUUID()}@example.com`;
    const password = VALID_SIGNUP_PASSWORD;

    const response = await app.request("/api/v1/auth/signup", {
      method: "POST",
      headers: apiKeyHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ email, password }),
    });

    expect(response.status).toBe(201);
    const body = (await response.json()) as { id: string; email: string };
    expect(body.email).toBe(email.toLowerCase());

    const [row] = await db
      .select({ passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, body.id));

    expect(await bcryptCompare(password, row.passwordHash)).toBe(true);
  });

  it("returns 409 when email is already registered", async () => {
    const response = await app.request("/api/v1/auth/signup", {
      method: "POST",
      headers: apiKeyHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        email: TEST_EMAIL,
        password: VALID_SIGNUP_PASSWORD,
      }),
    });

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: "An account with this email already exists",
    });
  });

  it("returns 401 when API key header is missing on signup", async () => {
    const response = await app.request("/api/v1/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: `signup.${randomUUID()}@example.com`,
        password: VALID_SIGNUP_PASSWORD,
      }),
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: "API key is required",
    });
  });

  it("returns 403 when API key is invalid on signup", async () => {
    const response = await app.request("/api/v1/auth/signup", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": "wrong-key",
      },
      body: JSON.stringify({
        email: `signup.${randomUUID()}@example.com`,
        password: VALID_SIGNUP_PASSWORD,
      }),
    });

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: "Invalid API key",
    });
  });

  it("returns 400 for invalid email on signup", async () => {
    const response = await app.request("/api/v1/auth/signup", {
      method: "POST",
      headers: apiKeyHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        email: "not-an-email",
        password: VALID_SIGNUP_PASSWORD,
      }),
    });

    expect(response.status).toBe(400);
  });

  it("returns 400 for empty password on signup", async () => {
    const response = await app.request("/api/v1/auth/signup", {
      method: "POST",
      headers: apiKeyHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        email: `signup.${randomUUID()}@example.com`,
        password: "",
      }),
    });

    expect(response.status).toBe(400);
  });

  it("returns 400 when signup password is too weak", async () => {
    const response = await app.request("/api/v1/auth/signup", {
      method: "POST",
      headers: apiKeyHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        email: `signup.${randomUUID()}@example.com`,
        password: "short",
      }),
    });

    expect(response.status).toBe(400);
    const body = (await response.json()) as {
      error: { message: string; path: string[] }[];
    };
    expect(
      body.error.some(
        (issue) =>
          issue.path.includes("password") &&
          /at least 12 characters/i.test(issue.message),
      ),
    ).toBe(true);
  });

  it("allows login for an existing user with a grandfathered weak password", async () => {
    const response = await app.request("/api/v1/auth/login", {
      method: "POST",
      headers: apiKeyHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        email: TEST_EMAIL,
        password: TEST_PASSWORD,
      }),
    });

    expect(response.status).toBe(200);
  });

  it("returns 400 for malformed JSON on signup", async () => {
    const response = await app.request("/api/v1/auth/signup", {
      method: "POST",
      headers: apiKeyHeaders({ "Content-Type": "application/json" }),
      body: "{",
    });

    expect(response.status).toBe(400);
  });

  it("returns 401 for GET /me without a bearer token", async () => {
    const response = await app.request("/api/v1/auth/me");

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: "You must be logged in to access this resource",
    });
  });

  it("returns the authenticated user id for GET /me", async () => {
    const token = await signTestToken(AUTH_USER_ID);

    const response = await app.request("/api/v1/auth/me", {
      headers: authBearerHeaders(token),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      id: AUTH_USER_ID,
      email: TEST_EMAIL,
      emailVerified: true,
    });
  });

  it("returns 401 for GET /me when bearer token is expired", async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = await sign(
      { sub: AUTH_USER_ID, iat: now - 120, exp: now - 60 },
      config.jwt.accessSecret,
      "HS256",
    );

    const response = await app.request("/api/v1/auth/me", {
      headers: authBearerHeaders(token),
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: "You must be logged in to access this resource",
    });
  });

  it("does not require an API key for GET /me", async () => {
    const token = await signTestToken(AUTH_USER_ID);

    const response = await app.request("/api/v1/auth/me", {
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      id: AUTH_USER_ID,
      email: TEST_EMAIL,
      emailVerified: true,
    });
  });

  it("creates an unverified user on signup", async () => {
    const email = `token.signup.${randomUUID()}@example.com`;

    const response = await app.request("/api/v1/auth/signup", {
      method: "POST",
      headers: apiKeyHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ email, password: VALID_SIGNUP_PASSWORD }),
    });

    expect(response.status).toBe(201);
    const body = (await response.json()) as { id: string };

    const [row] = await db
      .select({
        emailVerifiedAt: users.emailVerifiedAt,
      })
      .from(users)
      .where(eq(users.id, body.id));

    expect(row.emailVerifiedAt).toBeNull();
  });

  it("verifies email with a valid token", async () => {
    const email = `verify.flow.${randomUUID()}@example.com`;
    const signupRes = await app.request("/api/v1/auth/signup", {
      method: "POST",
      headers: apiKeyHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ email, password: VALID_SIGNUP_PASSWORD }),
    });
    const { id } = (await signupRes.json()) as { id: string };
    const token = await assignVerificationTokenToUser(id);

    const verifyRes = await app.request("/api/v1/auth/verify-email", {
      method: "POST",
      headers: apiKeyHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ token }),
    });

    expect(verifyRes.status).toBe(200);
    expect(await verifyRes.json()).toEqual({ verified: true });

    // Opening the link again is harmless.
    const againRes = await app.request("/api/v1/auth/verify-email", {
      method: "POST",
      headers: apiKeyHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ token }),
    });
    expect(againRes.status).toBe(200);
  });

  it("returns 400 for an invalid verification token", async () => {
    const response = await app.request("/api/v1/auth/verify-email", {
      method: "POST",
      headers: apiKeyHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ token: "invalid-token" }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: INVALID_VERIFICATION_TOKEN_MESSAGE,
    });
  });

  it("returns a generic message for resend verification", async () => {
    const response = await app.request("/api/v1/auth/resend-verification", {
      method: "POST",
      headers: apiKeyHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ email: "nobody@example.com" }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      message: "If your account needs verification, we sent an email.",
    });
  });

  it("resend verification triggers for an unverified account", async () => {
    const email = `resend.unverified.${randomUUID()}@example.com`;

    const signupRes = await app.request("/api/v1/auth/signup", {
      method: "POST",
      headers: apiKeyHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ email, password: VALID_SIGNUP_PASSWORD }),
    });
    expect(signupRes.status).toBe(201);

    const response = await app.request("/api/v1/auth/resend-verification", {
      method: "POST",
      headers: apiKeyHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ email }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      message: "If your account needs verification, we sent an email.",
    });
  });

  it("login re-sends verification when the stored token is expired", async () => {
    const email = `login.resend.${randomUUID()}@example.com`;
    const password = VALID_SIGNUP_PASSWORD;

    const signupRes = await app.request("/api/v1/auth/signup", {
      method: "POST",
      headers: apiKeyHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ email, password }),
    });
    expect(signupRes.status).toBe(201);

    await db
      .update(users)
      .set({ emailVerificationExpiresAt: new Date(Date.now() - 60_000) })
      .where(eq(lower(users.email), email));

    const loginRes = await app.request("/api/v1/auth/login", {
      method: "POST",
      headers: apiKeyHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ email, password }),
    });

    expect(loginRes.status).toBe(200);
    expect(await loginRes.json()).toEqual({
      token: expect.any(String),
    });
  });

  it("allows login after signup", async () => {
    const email = `login.after.signup.${randomUUID()}@example.com`;
    const password = VALID_SIGNUP_PASSWORD;

    const signupRes = await app.request("/api/v1/auth/signup", {
      method: "POST",
      headers: apiKeyHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ email, password }),
    });
    expect(signupRes.status).toBe(201);

    const loginRes = await app.request("/api/v1/auth/login", {
      method: "POST",
      headers: apiKeyHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ email, password }),
    });

    expect(loginRes.status).toBe(200);
  });
});
