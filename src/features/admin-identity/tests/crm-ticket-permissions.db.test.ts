// CRM ticket permissions (fork issue #18) at the HTTP seam: after
// seedIdentity, crm_staff holds tickets:read, tickets:write and tickets:reply.
// Real Better Auth, disposable PostgreSQL. See identity-test-db.ts for setup.
// The tickets themselves belong to CRM; this only checks the permission names.
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import {
  apiRequest,
  cookieFrom,
  pointAtTestDatabase,
  testDatabaseUrl,
} from "./identity-test-db";
import { conformsToContract } from "./identity-contract";

pointAtTestDatabase();
// Generated per run, never stored.
const password = `crm-${randomUUID()}`;
const ticketPermissions = [
  "tickets:read",
  "tickets:write",
  "tickets:reply",
] as const;

describe.skipIf(!testDatabaseUrl)(
  "CRM ticket permissions against PostgreSQL",
  async () => {
    const { auth } = await import("@/server/auth");
    const { seedIdentity } = await import("../server/services/identity-seed");
    const { handleCheckRequest } =
      await import("../server/actions/identity-api");
    const { staffEmail, testCustomer } = await import("../utils/test-accounts");

    const cookies = new Map<string, string>();
    const sessionOf = async (email: string) => {
      const cached = cookies.get(email);
      if (cached) return cached;
      const response = await auth.handler(
        apiRequest("/api/auth/sign-in/email", {
          method: "POST",
          body: JSON.stringify({ email, password }),
        }),
      );
      expect(response.status).toBe(200);
      const cookie = cookieFrom(response);
      cookies.set(email, cookie);
      return cookie;
    };
    // Every response is checked against api/openapi.yaml.
    const check = async (permission: string, email?: string) => {
      const cookie = email ? await sessionOf(email) : undefined;
      const response = await handleCheckRequest(
        apiRequest(
          `/api/v1/identity/check?permission=${encodeURIComponent(permission)}`,
          { headers: cookie ? { cookie } : {} },
        ),
      );
      await conformsToContract("/api/v1/identity/check", "get", response);
      return response;
    };

    beforeAll(async () => {
      await seedIdentity({ ...process.env, IDENTITY_TEST_PASSWORD: password });
    });

    it.each(ticketPermissions)(
      "answers 200 for staff-crm@test.local on %s",
      async (permission) => {
        const response = await check(permission, staffEmail("crm"));
        expect(response.status).toBe(200);
        const body = await response.json();
        expect(body.data.permission).toBe(permission);
        expect(typeof body.data.actor.userId).toBe("string");
      },
    );

    it.each(ticketPermissions)(
      "answers 403 for customer@test.local on %s",
      async (permission) => {
        const response = await check(permission, testCustomer.email);
        expect(response.status).toBe(403);
        expect((await response.json()).error.code).toBe("FORBIDDEN");
      },
    );

    it.each(ticketPermissions)(
      "answers 403 for another module's staff user on %s",
      async (permission) => {
        for (const other of ["marketplace", "admin-identity"] as const) {
          const response = await check(permission, staffEmail(other));
          expect(response.status).toBe(403);
          expect((await response.json()).error.code).toBe("FORBIDDEN");
        }
      },
    );

    it.each(ticketPermissions)(
      "answers 401 without a session on %s",
      async (permission) => {
        const response = await check(permission);
        expect(response.status).toBe(401);
        expect((await response.json()).error.code).toBe("UNAUTHENTICATED");
      },
    );

    it("keeps crm_staff's earlier customer permissions", async () => {
      for (const permission of ["customers:read", "customer_notes:write"]) {
        expect((await check(permission, staffEmail("crm"))).status).toBe(200);
      }
    });
  },
);
