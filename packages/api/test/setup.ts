import "./env";

import { afterEach } from "bun:test";
import { resolve } from "node:path";

import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

import {
  disableRateLimitsForTests,
  resetRateLimitOverrides,
} from "../src/common/rate-limit-config";

const testDatabaseUrl = resolveTestDatabaseUrl();

process.env.NODE_ENV = "test";
process.env.DATABASE_URL = testDatabaseUrl;
process.env.JWT_ACCESS_SECRET ??= "test-secret";
process.env.ADMIN_JWT_SECRET ??= "test-admin-secret-0123456789abcdef";
process.env.BASE_URL ??= "https://api.test";
process.env.FILE_STORAGE_URL ??= "https://cdn.test/";

// Tests that check a 429 turn one limit back on with `setRateLimitForTests`.
disableRateLimitsForTests();
afterEach(resetRateLimitOverrides);

await migrateDatabase(testDatabaseUrl);

const { seedTestApiKey } = await import("./seed-api-key");
await seedTestApiKey();

function resolveTestDatabaseUrl() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required for tests");
  }

  const parsed = new URL(process.env.DATABASE_URL);
  return parsed.toString();
}

async function migrateDatabase(databaseUrl: string) {
  const pool = new Pool({ connectionString: databaseUrl });

  try {
    console.log("Migrating database");
    const db = drizzle(pool);
    await migrate(db, {
      migrationsFolder: resolve(process.cwd(), "drizzle"),
    });
  } finally {
    await pool.end();
  }
}
