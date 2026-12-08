import { createHash, randomBytes } from "node:crypto";

/**
 * Tokens in email links (verify email, reset password, share invite):
 * 32 random bytes (256 bits), base64url. Only the SHA-256 hash is stored.
 * The token is random, not a password, so a fast hash is correct here: a slow
 * hash (bcrypt) only protects low-entropy input, and the lookup needs a
 * deterministic hash.
 */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
