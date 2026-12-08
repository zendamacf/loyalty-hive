import { describe, expect, it } from "bun:test";
import { randomUUID } from "node:crypto";
import { hash as bcryptHash } from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "../db/client.js";
import { users } from "../db/schema.js";
import { BCRYPT_COST } from "./constants.js";
import {
  assignVerificationTokenToUser,
  userNeedsVerificationEmail,
  verifyEmailWithToken,
} from "./email-verification.js";

describe("[Unit] email verification", () => {
  it("verifies a valid token and marks the user verified", async () => {
    const email = `verify.${randomUUID()}@example.com`;
    const passwordHash = await bcryptHash("ValidPass1234", BCRYPT_COST);

    const [created] = await db
      .insert(users)
      .values({ email, passwordHash })
      .returning({ id: users.id });

    const token = await assignVerificationTokenToUser(created.id);
    const result = await verifyEmailWithToken(token);

    expect(result).toEqual({ ok: true, userId: created.id });

    const [row] = await db
      .select({
        emailVerifiedAt: users.emailVerifiedAt,
        tokenHash: users.emailVerificationTokenHash,
      })
      .from(users)
      .where(eq(users.id, created.id));

    expect(row.emailVerifiedAt).not.toBeNull();
    expect(row.tokenHash).not.toBeNull();
  });

  it("returns ok when the same token is used again", async () => {
    const [created] = await db
      .insert(users)
      .values({
        email: `verify.twice.${randomUUID()}@example.com`,
        passwordHash: "x",
      })
      .returning({ id: users.id });

    const token = await assignVerificationTokenToUser(created.id);
    expect(await verifyEmailWithToken(token)).toEqual({
      ok: true,
      userId: created.id,
    });
    expect(await verifyEmailWithToken(token)).toEqual({
      ok: true,
      userId: created.id,
    });
  });

  it("rejects an invalid token", async () => {
    const result = await verifyEmailWithToken("not-a-real-token");
    expect(result).toEqual({ ok: false });
  });

  it("detects when a verification email should be sent", () => {
    expect(
      userNeedsVerificationEmail({
        emailVerifiedAt: new Date(),
        emailVerificationTokenHash: "abc",
        emailVerificationExpiresAt: new Date(Date.now() + 60_000),
      }),
    ).toBe(false);

    expect(
      userNeedsVerificationEmail({
        emailVerifiedAt: null,
        emailVerificationTokenHash: null,
        emailVerificationExpiresAt: null,
      }),
    ).toBe(true);

    expect(
      userNeedsVerificationEmail({
        emailVerifiedAt: null,
        emailVerificationTokenHash: "abc",
        emailVerificationExpiresAt: new Date(Date.now() - 60_000),
      }),
    ).toBe(true);

    expect(
      userNeedsVerificationEmail({
        emailVerifiedAt: null,
        emailVerificationTokenHash: "abc",
        emailVerificationExpiresAt: new Date(Date.now() + 60_000),
      }),
    ).toBe(false);
  });

  it("rejects an expired verification token", async () => {
    const email = `expired.${randomUUID()}@example.com`;
    const passwordHash = await bcryptHash("ValidPass1234", BCRYPT_COST);

    const [created] = await db
      .insert(users)
      .values({ email, passwordHash })
      .returning({ id: users.id });

    const token = await assignVerificationTokenToUser(created.id);

    await db
      .update(users)
      .set({ emailVerificationExpiresAt: new Date(Date.now() - 60_000) })
      .where(eq(users.id, created.id));

    const result = await verifyEmailWithToken(token);
    expect(result).toEqual({ ok: false });
  });

  it("accepts verify when the user is already verified", async () => {
    const email = `already.${randomUUID()}@example.com`;
    const passwordHash = await bcryptHash("ValidPass1234", BCRYPT_COST);

    const [created] = await db
      .insert(users)
      .values({ email, passwordHash })
      .returning({ id: users.id });

    const token = await assignVerificationTokenToUser(created.id);

    await db
      .update(users)
      .set({ emailVerifiedAt: new Date() })
      .where(eq(users.id, created.id));

    const result = await verifyEmailWithToken(token);
    expect(result).toEqual({ ok: true, userId: created.id });
  });
});
