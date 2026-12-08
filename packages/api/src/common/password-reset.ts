import { hash as bcryptHash } from "bcryptjs";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "../db/client.js";
import { users } from "../db/schema.js";
import { buildEmailLink } from "./app-links.js";
import { BCRYPT_COST, PASSWORD_RESET_TTL_MINUTES } from "./constants.js";
import { sendTemplatedEmail } from "./mail/send-templated-email.js";
import { generateToken, hashToken } from "./tokens.js";

/**
 * Password reset security properties:
 * - Token: see `tokens.ts`.
 * - Expiry: PASSWORD_RESET_TTL_MINUTES.
 * - Single use: the hash is cleared when the password changes. A new request
 *   replaces an earlier token.
 * - Sessions: success sets `password_changed_at`, so earlier JWTs are rejected.
 */

/**
 * Stores a new reset token for the user, then sends the email in the
 * background, so the response time does not show which emails exist.
 */
export async function issueAndSendPasswordResetEmail(
  userId: string,
  email: string,
): Promise<void> {
  const token = generateToken();
  await db
    .update(users)
    .set({
      passwordResetTokenHash: hashToken(token),
      passwordResetExpiresAt: new Date(
        Date.now() + PASSWORD_RESET_TTL_MINUTES * 60 * 1000,
      ),
    })
    .where(eq(users.id, userId));

  void sendTemplatedEmail("resetPassword", email, {
    resetUrl: buildEmailLink("reset-password", token),
    expiresInMinutes: PASSWORD_RESET_TTL_MINUTES,
  }).catch((error) => {
    console.error("[auth] Failed to send password reset email", error);
  });
}

export async function resetPasswordWithToken(
  token: string,
  newPassword: string,
): Promise<{ ok: true; userId: string } | { ok: false }> {
  const tokenHash = hashToken(token);

  const [user] = await db
    .select({ id: users.id, expiresAt: users.passwordResetExpiresAt })
    .from(users)
    .where(
      and(eq(users.passwordResetTokenHash, tokenHash), isNull(users.deletedAt)),
    );

  if (!user?.expiresAt || user.expiresAt.getTime() < Date.now()) {
    return { ok: false };
  }

  const passwordHash = await bcryptHash(newPassword, BCRYPT_COST);

  // Matching on the token hash makes the update single-use if two requests race.
  const updated = await db
    .update(users)
    .set({
      passwordHash,
      passwordChangedAt: new Date(),
      passwordResetTokenHash: null,
      passwordResetExpiresAt: null,
    })
    .where(
      and(eq(users.id, user.id), eq(users.passwordResetTokenHash, tokenHash)),
    )
    .returning({ id: users.id });

  if (updated.length === 0) {
    return { ok: false };
  }

  return { ok: true, userId: user.id };
}
