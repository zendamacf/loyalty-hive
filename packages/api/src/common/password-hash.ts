import { compare as bcryptCompare, hash as bcryptHash } from "bcryptjs";

import { BCRYPT_COST } from "./constants.js";

/** Compared against when there is no account, so the response time does not show which emails exist. */
let dummyPasswordHash: Promise<string> | undefined;
function getDummyPasswordHash(): Promise<string> {
  dummyPasswordHash ??= bcryptHash("dummy-password-for-timing", BCRYPT_COST);
  return dummyPasswordHash;
}

/**
 * Checks a password against a bcrypt hash. Without a hash (no account), it
 * compares against a dummy hash and returns false, so it takes the same time.
 */
export async function verifyPassword(
  password: string,
  passwordHash: string | undefined,
): Promise<boolean> {
  const valid = await bcryptCompare(
    password,
    passwordHash ?? (await getDummyPasswordHash()),
  ).catch(() => false);
  return valid && passwordHash !== undefined;
}
