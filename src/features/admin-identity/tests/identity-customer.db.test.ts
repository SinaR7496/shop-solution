// GET /api/v1/identity/customer at the HTTP seam: real Better Auth, real
// Customer rows, disposable PostgreSQL. See identity-test-db.ts for setup.
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  apiRequest,
  cookieFrom,
  pointAtTestDatabase,
  testDatabaseUrl,
} from "./identity-test-db";
import { conformsToContract } from "./identity-contract";

pointAtTestDatabase();

describe.skipIf(!testDatabaseUrl)(
  "identity customer endpoint against PostgreSQL",
  async () => {
    const { auth } = await import("@/server/auth");
    const { db } = await import("@/server/db");
    const { handleCustomerRequest } =
      await import("../server/actions/identity-api");
    const { seedIdentity } = await import("../server/services/identity-seed");
    const { testCustomer } = await import("../utils/test-accounts");

    const email = "it-identity-customer@example.test";
    const other = "it-identity-customer-other@example.test";
    const password = "correct-horse-battery";
    let cookie = "";
    let userId = "";
    let otherUserId = "";

    const signIn = async (address: string, pw = password) => {
      const response = await auth.handler(
        apiRequest("/api/auth/sign-in/email", {
          method: "POST",
          body: JSON.stringify({ email: address, password: pw }),
        }),
      );
      expect(response.status).toBe(200);
      return cookieFrom(response);
    };
    const signUp = async (address: string) => {
      const response = await auth.handler(
        apiRequest("/api/auth/sign-up/email", {
          method: "POST",
          body: JSON.stringify({
            name: "Customer test",
            email: address,
            password,
          }),
        }),
      );
      expect(response.status).toBe(200);
      return (await db.user.findUniqueOrThrow({ where: { email: address } }))
        .id;
    };
    // Every response is checked against api/openapi.yaml.
    const customer = async (cookieHeader?: string, path = "") => {
      const response = await handleCustomerRequest(
        apiRequest(`/api/v1/identity/customer${path}`, {
          headers: cookieHeader ? { cookie: cookieHeader } : {},
        }),
      );
      await conformsToContract("/api/v1/identity/customer", "get", response);
      return response;
    };
    const cleanUp = async () => {
      const users = await db.user.findMany({
        where: { email: { in: [email, other] } },
        select: { id: true },
      });
      const ids = users.map((u) => u.id);
      await db.customer.deleteMany({ where: { userId: { in: ids } } });
      await db.user.deleteMany({ where: { id: { in: ids } } });
    };

    beforeAll(async () => {
      await cleanUp();
      userId = await signUp(email);
      otherUserId = await signUp(other);
      cookie = await signIn(email);
    });

    afterEach(() => {
      vi.unstubAllEnvs();
    });

    afterAll(cleanUp);

    it("answers 401 without a session and creates nothing", async () => {
      const before = await db.customer.count();
      const response = await customer();
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({
        error: { code: "UNAUTHENTICATED", message: "Sign in to continue." },
      });
      expect(await db.customer.count()).toBe(before);
    });

    it("creates exactly one Customer row on first use, for concurrent calls too", async () => {
      await db.customer.deleteMany({ where: { userId } });
      const responses = await Promise.all(
        Array.from({ length: 10 }, () => customer(cookie)),
      );
      const bodies = await Promise.all(responses.map((r) => r.json()));
      for (const response of responses) {
        expect(response.status).toBe(200);
        expect(response.headers.get("cache-control")).toBe("no-store");
      }
      const rows = await db.customer.findMany({ where: { userId } });
      expect(rows).toHaveLength(1);
      for (const body of bodies) {
        expect(body).toEqual({ data: { userId, customerId: rows[0].id } });
      }
      const token = cookie.split("=")[1].split(".")[0];
      expect(JSON.stringify(bodies)).not.toContain(token);
    });

    it("returns an existing row unchanged", async () => {
      const row = await db.customer.update({
        where: { userId },
        data: { displayName: "Set by CRM" },
      });
      const response = await customer(cookie);
      expect(await response.json()).toEqual({
        data: { userId, customerId: row.id },
      });
      expect(
        await db.customer.findUniqueOrThrow({ where: { userId } }),
      ).toEqual(row);
      expect(await db.customer.count({ where: { userId } })).toBe(1);
    });

    it("ignores a userId in the query and never provisions another user", async () => {
      await db.customer.deleteMany({ where: { userId: otherUserId } });
      const response = await customer(cookie, `?userId=${otherUserId}`);
      expect(response.status).toBe(200);
      expect((await response.json()).data.userId).toBe(userId);
      expect(await db.customer.count({ where: { userId: otherUserId } })).toBe(
        0,
      );
    });

    it("returns the seeded customer's customerId for customer@test.local", async () => {
      const testPassword = "test-accounts-password";
      vi.stubEnv("IDENTITY_TEST_PASSWORD", testPassword);
      const seeded = await seedIdentity();
      const response = await customer(
        await signIn(testCustomer.email, testPassword),
      );
      expect(response.status).toBe(200);
      const seededUser = seeded.accounts.find(
        (a) => a.email === testCustomer.email,
      );
      expect(await response.json()).toEqual({
        data: { userId: seededUser?.userId, customerId: seeded.customerId },
      });
    });
  },
);
