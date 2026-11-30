// GET /api/v1/identity/session and /check at the HTTP seam: real Better Auth,
// real grants, disposable PostgreSQL. See identity-test-db.ts for setup.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  apiRequest,
  cookieFrom,
  testDatabaseUrl,
  pointAtTestDatabase,
} from "./identity-test-db";
import { conformsToContract } from "./identity-contract";

pointAtTestDatabase();

describe.skipIf(!testDatabaseUrl)(
  "identity HTTP API against PostgreSQL",
  async () => {
    const { auth } = await import("@/server/auth");
    const { db } = await import("@/server/db");
    const { handleCheckRequest, handleSessionRequest } =
      await import("../server/actions/identity-api");

    const email = "it-identity-api@example.test";
    const password = "correct-horse-battery";
    let cookie = "";
    let userId = "";

    const signIn = async () => {
      const response = await auth.handler(
        apiRequest("/api/auth/sign-in/email", {
          method: "POST",
          body: JSON.stringify({ email, password }),
        }),
      );
      expect(response.status).toBe(200);
      return cookieFrom(response);
    };
    // Every response is checked against api/openapi.yaml.
    const session = async (cookieHeader?: string) => {
      const response = await handleSessionRequest(
        apiRequest("/api/v1/identity/session", {
          headers: cookieHeader ? { cookie: cookieHeader } : {},
        }),
      );
      await conformsToContract("/api/v1/identity/session", "get", response);
      return response;
    };
    const check = async (permission: string | null, cookieHeader = cookie) => {
      const response = await handleCheckRequest(
        apiRequest(
          `/api/v1/identity/check${permission === null ? "" : `?permission=${encodeURIComponent(permission)}`}`,
          { headers: { cookie: cookieHeader } },
        ),
      );
      await conformsToContract("/api/v1/identity/check", "get", response);
      return response;
    };

    beforeAll(async () => {
      await db.user.deleteMany({ where: { email } });
      const signUp = await auth.handler(
        apiRequest("/api/auth/sign-up/email", {
          method: "POST",
          body: JSON.stringify({ name: "API test", email, password }),
        }),
      );
      expect(signUp.status).toBe(200);
      userId = (await db.user.findUniqueOrThrow({ where: { email } })).id;
      cookie = await signIn();
    });

    afterAll(async () => {
      await db.user.deleteMany({ where: { email } });
    });

    it("returns the signed-in actor without the session token", async () => {
      const response = await session(cookie);
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      const body = await response.json();
      expect(body).toEqual({ data: { userId, emailVerified: false } });
      const token = cookie.split("=")[1].split(".")[0];
      expect(JSON.stringify(body)).not.toContain(token);
    });

    it("answers 401 without a session", async () => {
      const response = await session();
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({
        error: { code: "UNAUTHENTICATED", message: "Sign in to continue." },
      });
    });

    it("answers 400 when the permission is missing", async () => {
      const response = await check(null);
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe("INVALID_INPUT");
    });

    it("answers 403 without a grant, and for an unknown permission", async () => {
      await db.userRole.deleteMany({ where: { userId } });
      expect((await check("users:read")).status).toBe(403);
      expect((await check("everything:allowed")).status).toBe(403);
    });

    it("answers 200 once a role grants the permission, 403 after revoking it", async () => {
      await db.userRole.create({ data: { userId, roleId: "auditor" } });
      const allowed = await check("users:read");
      expect(allowed.status).toBe(200);
      expect(await allowed.json()).toEqual({
        data: {
          permission: "users:read",
          actor: { userId, emailVerified: false },
        },
      });
      expect((await check("roles:assign")).status).toBe(403);

      await db.userRole.deleteMany({ where: { userId } });
      expect((await check("users:read")).status).toBe(403);
    });

    it("answers 401 once the session is revoked", async () => {
      const own = await signIn();
      const signOut = await auth.handler(
        apiRequest("/api/auth/sign-out", {
          method: "POST",
          headers: { cookie: own },
          body: "{}",
        }),
      );
      expect(signOut.status).toBe(200);
      expect((await session(own)).status).toBe(401);
      expect((await check("users:read", own)).status).toBe(401);
    });
  },
);
