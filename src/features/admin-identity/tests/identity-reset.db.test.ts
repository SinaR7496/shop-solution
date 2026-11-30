// POST /api/v1/identity/reset and the test accounts at the HTTP seam: real
// Better Auth, disposable PostgreSQL. See identity-test-db.ts for setup.
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import {
  apiRequest,
  cookieFrom,
  pointAtTestDatabase,
  testDatabaseUrl,
} from "./identity-test-db";
import { conformsToContract } from "./identity-contract";

pointAtTestDatabase();
const password = "test-accounts-password";

describe.skipIf(!testDatabaseUrl)(
  "identity reset against PostgreSQL",
  async () => {
    const { auth } = await import("@/server/auth");
    const { db } = await import("@/server/db");
    const { handleResetRequest } =
      await import("../server/actions/identity-reset");
    const { handleCheckRequest } =
      await import("../server/actions/identity-api");
    const { staffEmail, testAccounts, testCustomer } =
      await import("../utils/test-accounts");

    const enable = () => {
      vi.stubEnv("ENABLE_TEST_RESET", "true");
      vi.stubEnv("IDENTITY_TEST_PASSWORD", password);
    };
    const reset = async () => {
      const response = await handleResetRequest();
      const body = await conformsToContract(
        "/api/v1/identity/reset",
        "post",
        response,
      );
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return { status: response.status, body: body as any };
    };
    const signIn = (email: string, pw = password) =>
      auth.handler(
        apiRequest("/api/auth/sign-in/email", {
          method: "POST",
          body: JSON.stringify({ email, password: pw }),
        }),
      );
    const check = async (email: string, permission: string) => {
      const cookie = cookieFrom(await signIn(email));
      const response = await handleCheckRequest(
        apiRequest(`/api/v1/identity/check?permission=${permission}`, {
          headers: { cookie },
        }),
      );
      await conformsToContract("/api/v1/identity/check", "get", response);
      return response.status;
    };
    const outsider = "it-not-a-test-account@example.test";

    afterEach(() => {
      vi.unstubAllEnvs();
    });
    afterAll(async () => {
      await db.user.deleteMany({ where: { email: outsider } });
    });

    it("does not exist without ENABLE_TEST_RESET=true", async () => {
      vi.stubEnv("ENABLE_TEST_RESET", "");
      expect((await reset()).status).toBe(404);
    });

    it("does not exist in production, even with the flag", async () => {
      enable();
      vi.stubEnv("NODE_ENV", "production");
      expect((await reset()).status).toBe(404);
    });

    it("answers 503 when IDENTITY_TEST_PASSWORD is missing", async () => {
      vi.stubEnv("ENABLE_TEST_RESET", "true");
      vi.stubEnv("IDENTITY_TEST_PASSWORD", "");
      const { status, body } = await reset();
      expect(status).toBe(503);
      expect(body.error.message).toContain("IDENTITY_TEST_PASSWORD");
    });

    it("creates every test account with its role and the customer record", async () => {
      enable();
      const { status, body } = await reset();
      expect(status).toBe(200);
      expect(body.data.accounts.map((a: { email: string }) => a.email)).toEqual(
        testAccounts.map((a) => a.email),
      );
      for (const account of testAccounts) {
        expect((await signIn(account.email)).status).toBe(200);
      }
      const customer = await db.user.findUniqueOrThrow({
        where: { email: testCustomer.email },
        include: { roleAssignments: true, customer: true },
      });
      expect(customer.roleAssignments).toEqual([]);
      expect(customer.customer?.id).toBe(body.data.customerId);
      expect(JSON.stringify(body)).not.toContain(password);
    });

    it("gives each staff user its own module's permissions only", async () => {
      enable();
      await reset();
      expect(await check(staffEmail("admin-identity"), "roles:assign")).toBe(
        200,
      );
      expect(await check(staffEmail("marketplace"), "offers:approve")).toBe(
        200,
      );
      expect(await check(staffEmail("crm"), "customers:read")).toBe(200);
      expect(await check(staffEmail("crm"), "offers:approve")).toBe(403);
      expect(await check(staffEmail("logistics"), "users:read")).toBe(403);
      expect(await check(testCustomer.email, "customers:read")).toBe(403);
    });

    it("restores the known state and keeps user IDs stable", async () => {
      enable();
      const first = (await reset()).body.data;
      const crm = first.accounts.find(
        (a: { email: string }) => a.email === staffEmail("crm"),
      );
      // Drift: an extra grant and a changed password on test accounts.
      await db.userRole.create({
        data: { userId: crm.userId, roleId: "admin" },
      });
      await db.account.updateMany({
        where: { userId: crm.userId, providerId: "credential" },
        data: { password: "garbage" },
      });

      const second = (await reset()).body.data;
      expect(second).toEqual(first);
      expect(await check(staffEmail("crm"), "roles:assign")).toBe(403);
      expect((await signIn(staffEmail("crm"))).status).toBe(200);
    });

    it("leaves accounts that are not test accounts untouched", async () => {
      enable();
      await db.user.deleteMany({ where: { email: outsider } });
      await auth.api.signUpEmail({
        body: { name: "Outsider", email: outsider, password: "outsider-pass" },
      });
      const user = await db.user.findUniqueOrThrow({
        where: { email: outsider },
      });
      await db.userRole.create({
        data: { userId: user.id, roleId: "auditor" },
      });

      await reset();
      expect(
        await db.userRole.findMany({ where: { userId: user.id } }),
      ).toEqual([{ userId: user.id, roleId: "auditor" }]);
      expect((await signIn(outsider, "outsider-pass")).status).toBe(200);
    });
  },
);
