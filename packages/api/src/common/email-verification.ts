import { eq } from "drizzle-orm";
import { db } from "../db/client.js";
import { users } from "../db/schema.js";
import { EMAIL_VERIFICATION_TTL_HOURS } from "./constants.js";
import { sendVerificationEmail } from "./mail/verification-email.js";
import { generateToken, hashToken } from "./tokens.js";

export type VerificationEmailUserState = {
  emailVerifiedAt: Date | null;
  emailVerificationTokenHash: string | null;
  emailVerificationExpiresAt: Date | null;
};

export function userNeedsVerificationEmail(
  user: VerificationEmailUserState,
): boolean {
  if (user.emailVerifiedAt) {
    return false;
  }
  if (!user.emailVerificationTokenHash || !user.emailVerificationExpiresAt) {
    return true;
  }
  return user.emailVerificationExpiresAt.getTime() < Date.now();
}

function verificationExpiresAt(): Date {
  return new Date(Date.now() + EMAIL_VERIFICATION_TTL_HOURS * 60 * 60 * 1000);
}

async function persistVerificationTokenForUser(
  userId: string,
  token: string,
): Promise<void> {
  const tokenHash = hashToken(token);
  const expiresAt = verificationExpiresAt();

  await db
    .update(users)
    .set({
      emailVerificationTokenHash: tokenHash,
      emailVerificationExpiresAt: expiresAt,
    })
    .where(eq(users.id, userId));
}

/** Sends the verification email, then stores the token (only after a successful send). */
export async function issueAndSendVerificationEmail(
  userId: string,
  email: string,
): Promise<void> {
  const token = generateToken();
  await sendVerificationEmail(email, token);
  await persistVerificationTokenForUser(userId, token);
}

export async function assignVerificationTokenToUser(
  userId: string,
): Promise<string> {
  const token = generateToken();
  await persistVerificationTokenForUser(userId, token);
  return token;
}

/**
 * Verifies the email of the user with this token. The token is kept after
 * success, so opening the link again also returns ok.
 */
export async function verifyEmailWithToken(
  token: string,
): Promise<{ ok: true; userId: string } | { ok: false }> {
  const [user] = await db
    .select({
      id: users.id,
      emailVerifiedAt: users.emailVerifiedAt,
      expiresAt: users.emailVerificationExpiresAt,
    })
    .from(users)
    .where(eq(users.emailVerificationTokenHash, hashToken(token)));

  if (!user?.expiresAt) {
    return { ok: false };
  }

  if (user.emailVerifiedAt) {
    return { ok: true, userId: user.id };
  }

  if (user.expiresAt.getTime() < Date.now()) {
    return { ok: false };
  }

  await db
    .update(users)
    .set({ emailVerifiedAt: new Date() })
    .where(eq(users.id, user.id));

  return { ok: true, userId: user.id };
}
