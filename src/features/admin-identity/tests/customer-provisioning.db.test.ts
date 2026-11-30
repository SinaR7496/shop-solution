// Runs getOrCreateCustomer against real PostgreSQL. Skipped unless
// ADMIN_IDENTITY_TEST_DATABASE_URL points at a DISPOSABLE local database with
// the committed migrations applied: the test deletes its own users and their
// customer rows there.
//   docker run -d --rm --name shop-customer-pg -e POSTGRES_USER=shop \
//     -e POSTGRES_PASSWORD=shop -e POSTGRES_DB=shop_customer_test \
//     -p 127.0.0.1:55434:5432 postgres:17-alpine
//   DATABASE_URL=postgresql://shop:shop@localhost:55434/shop_customer_test pnpm db:deploy
//   ADMIN_IDENTITY_TEST_DATABASE_URL=<same URL> pnpm test customer-provisioning.db
import { afterAll, beforeEach, describe, expect, it } from "vitest";

const url = process.env.ADMIN_IDENTITY_TEST_DATABASE_URL;
if (url && !/^postgres(ql)?:\/\/[^@]+@(localhost|127\.0\.0\.1)[:/]/.test(url)) {
  throw new Error("ADMIN_IDENTITY_TEST_DATABASE_URL must be a local database");
}

// db.ts reads DATABASE_URL on import, so point it at the test database first.
if (url) process.env.DATABASE_URL = url;
const { db } = await import("@/server/db");
const { getOrCreateCustomer } =
  await import("../server/services/customer-provisioning");
const { insertCustomerLink } =
  await import("../server/repositories/customer-repository");

describe.skipIf(!url)("getOrCreateCustomer against PostgreSQL", () => {
  const users = ["it-customer-1", "it-customer-2"];

  beforeEach(async () => {
    await db.customer.deleteMany({ where: { userId: { in: users } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.user.createMany({
      data: users.map((id) => ({
        id,
        name: id,
        email: `${id}@example.test`,
        emailVerified: true,
      })),
    });
  });

  afterAll(async () => {
    await db.customer.deleteMany({ where: { userId: { in: users } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.$disconnect();
  });

  it("creates one empty row on first use", async () => {
    const link = await getOrCreateCustomer("it-customer-1");
    const row = await db.customer.findUniqueOrThrow({
      where: { userId: "it-customer-1" },
    });
    expect(link).toEqual({ customerId: row.id, userId: "it-customer-1" });
    expect(row.displayName).toBeNull();
  });

  it("returns an existing row unchanged, CRM fields included", async () => {
    const before = await db.customer.create({
      data: { userId: "it-customer-1", displayName: "Set by CRM" },
    });
    const link = await getOrCreateCustomer("it-customer-1");
    const after = await db.customer.findUniqueOrThrow({
      where: { id: before.id },
    });
    expect(link.customerId).toBe(before.id);
    expect(after).toEqual(before);
  });

  it("reports a duplicate insert as lost race, not as an error", async () => {
    await getOrCreateCustomer("it-customer-1");
    expect(await insertCustomerLink("it-customer-1")).toBeNull();
  });

  it("creates exactly one row for concurrent first calls", async () => {
    const results = await Promise.all(
      Array.from({ length: 20 }, () => getOrCreateCustomer("it-customer-2")),
    );
    const rows = await db.customer.findMany({
      where: { userId: "it-customer-2" },
    });
    expect(rows).toHaveLength(1);
    expect(new Set(results.map((r) => r.customerId))).toEqual(
      new Set([rows[0].id]),
    );
  });
});
