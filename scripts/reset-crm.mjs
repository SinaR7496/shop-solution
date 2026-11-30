import "dotenv/config";
import { pathToFileURL } from "node:url";
import pg from "pg";

export function crmTestDatabase(
  testUrl,
  developmentUrl = process.env.DATABASE_URL,
) {
  if (!testUrl)
    throw new Error(
      "Set CRM_TEST_DATABASE_URL to a separate PostgreSQL database ending in _test.",
    );
  const target = new URL(testUrl);
  const development = developmentUrl ? new URL(developmentUrl) : undefined;
  const host = (url) =>
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
      ? "loopback"
      : url.hostname;
  if (
    !["postgresql:", "postgres:"].includes(target.protocol) ||
    target.search ||
    target.hash ||
    !/^\/[A-Za-z0-9_]+_test$/.test(target.pathname) ||
    (development &&
      host(target) === host(development) &&
      (target.port || "5432") === (development.port || "5432") &&
      target.pathname === development.pathname)
  ) {
    throw new Error("Refusing to reset a non-test or development database.");
  }
  return testUrl;
}

export async function resetCrm(testUrl) {
  const pool = new pg.Pool({
    connectionString: crmTestDatabase(testUrl),
    connectionTimeoutMillis: 5000,
  });
  try {
    // No CASCADE: foreign-owned records and migration history must survive.
    await pool.query(
      'TRUNCATE TABLE "crm_support_reply", "crm_support_ticket", "crm_customer_note", "crm_received_event"',
    );
  } finally {
    await pool.end();
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await resetCrm(process.env.CRM_TEST_DATABASE_URL);
  console.log(
    "CRM-owned test records reset; shared accounts and commerce data preserved.",
  );
}
