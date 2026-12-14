const SEMVER_PATTERN = /^(\d+)\.(\d+)\.(\d+)$/;

function parseSemver(version: string): number[] | null {
  const match = SEMVER_PATTERN.exec(version.trim());

  return match ? match.slice(1).map(Number) : null;
}

/** True when `current` is older than `minimum`. Invalid versions are never below the minimum. */
export function isBelowMinimumVersion(
  current: string,
  minimum: string,
): boolean {
  const currentParts = parseSemver(current);
  const minimumParts = parseSemver(minimum);

  if (!currentParts || !minimumParts) {
    return false;
  }

  for (let i = 0; i < 3; i++) {
    if (currentParts[i] !== minimumParts[i]) {
      return currentParts[i] < minimumParts[i];
    }
  }

  return false;
}
