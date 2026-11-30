// Error mapping of the identity HTTP API for cases a real database cannot
// produce on demand (identity store down). The rules themselves are covered
// against PostgreSQL in identity-api.db.test.ts.
import { beforeEach, describe, expect, it, vi } from "vitest";

const readShopActor = vi.fn();
const checkShopPermission = vi.fn();
vi.mock("../server/services/shop-actor", () => ({
  readShopActor,
  checkShopPermission,
}));
const getOrCreateCustomer = vi.fn();
vi.mock("../server/services/customer-provisioning", () => ({
  getOrCreateCustomer,
}));

const { handleCheckRequest, handleCustomerRequest, handleSessionRequest } =
  await import("../server/actions/identity-api");

const request = (path: string) => new Request(`http://localhost:3000${path}`);

beforeEach(() => {
  vi.restoreAllMocks();
  readShopActor.mockReset();
  checkShopPermission.mockReset();
  getOrCreateCustomer.mockReset();
});

const signedIn = (userId = "user-1") => ({
  kind: "authenticated",
  actor: { userId, emailVerified: true },
});

describe("GET /api/v1/identity/customer", () => {
  it("answers 401 without a session and never provisions", async () => {
    readShopActor.mockResolvedValue({ kind: "anonymous" });
    const response = await handleCustomerRequest(
      request("/api/v1/identity/customer"),
    );
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      error: { code: "UNAUTHENTICATED", message: "Sign in to continue." },
    });
    expect(getOrCreateCustomer).not.toHaveBeenCalled();
  });

  it("answers 503 when the session check is unavailable", async () => {
    readShopActor.mockResolvedValue({ kind: "unavailable" });
    const response = await handleCustomerRequest(
      request("/api/v1/identity/customer"),
    );
    expect(response.status).toBe(503);
    expect((await response.json()).error.code).toBe("IDENTITY_UNAVAILABLE");
    expect(getOrCreateCustomer).not.toHaveBeenCalled();
  });

  it("answers 503 when provisioning fails in the database", async () => {
    readShopActor.mockResolvedValue(signedIn());
    getOrCreateCustomer.mockRejectedValue(new Error("connection refused"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await handleCustomerRequest(
      request("/api/v1/identity/customer"),
    );
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = await response.json();
    expect(body.error.code).toBe("IDENTITY_UNAVAILABLE");
    expect(JSON.stringify(body)).not.toContain("connection refused");
  });

  it("answers 200 with the session user's customerId", async () => {
    readShopActor.mockResolvedValue(signedIn("user-1"));
    getOrCreateCustomer.mockResolvedValue({
      userId: "user-1",
      customerId: "cust-1",
    });
    const incoming = new Request(
      "http://localhost:3000/api/v1/identity/customer",
      {
        headers: { cookie: "better-auth.session_token=abc" },
      },
    );
    const response = await handleCustomerRequest(incoming);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      data: { userId: "user-1", customerId: "cust-1" },
    });
    expect(readShopActor).toHaveBeenCalledWith(incoming.headers);
  });

  // A GET request cannot carry a body; the handler never reads one.
  it("ignores a userId in the query or in headers", async () => {
    readShopActor.mockResolvedValue(signedIn("user-1"));
    getOrCreateCustomer.mockImplementation(async (userId: string) => ({
      userId,
      customerId: `cust-of-${userId}`,
    }));
    const forged = new Request(
      "http://localhost:3000/api/v1/identity/customer?userId=victim&user_id=victim",
      { headers: { "x-user-id": "victim", "x-userid": "victim" } },
    );
    const response = await handleCustomerRequest(forged);
    expect(await response.json()).toEqual({
      data: { userId: "user-1", customerId: "cust-of-user-1" },
    });
    expect(getOrCreateCustomer).toHaveBeenCalledTimes(1);
    expect(getOrCreateCustomer).toHaveBeenCalledWith("user-1");
  });
});

describe("identity HTTP API error mapping", () => {
  it("answers 503 when the identity store is unavailable", async () => {
    readShopActor.mockResolvedValue({ kind: "unavailable" });
    const session = await handleSessionRequest(
      request("/api/v1/identity/session"),
    );
    expect(session.status).toBe(503);
    expect((await session.json()).error.code).toBe("IDENTITY_UNAVAILABLE");

    checkShopPermission.mockResolvedValue({ kind: "unavailable" });
    const check = await handleCheckRequest(
      request("/api/v1/identity/check?permission=users:read"),
    );
    expect(check.status).toBe(503);
  });

  it("rejects a blank or oversized permission before checking", async () => {
    for (const value of ["", "%20%20", "a".repeat(101)]) {
      const response = await handleCheckRequest(
        request(`/api/v1/identity/check?permission=${value}`),
      );
      expect(response.status).toBe(400);
    }
    expect(checkShopPermission).not.toHaveBeenCalled();
  });

  it("passes the caller's headers to the permission check", async () => {
    checkShopPermission.mockResolvedValue({ kind: "forbidden" });
    const incoming = new Request(
      "http://localhost:3000/api/v1/identity/check?permission=users:read",
      { headers: { cookie: "better-auth.session_token=abc" } },
    );
    const response = await handleCheckRequest(incoming);
    expect(response.status).toBe(403);
    expect(checkShopPermission).toHaveBeenCalledWith(
      incoming.headers,
      "users:read",
    );
  });
});

describe("identity contract (api/openapi.yaml)", async () => {
  const { contract, conformsToContract } = await import("./identity-contract");

  it("has version 1.1.0 and documents every endpoint", () => {
    expect(contract.info.version).toBe("1.1.0");
    expect(Object.keys(contract.paths)).toEqual([
      "/api/v1/identity/session",
      "/api/v1/identity/check",
      "/api/v1/identity/customer",
      "/api/v1/identity/reset",
    ]);
  });

  it("documents every status the customer endpoint returns", async () => {
    const cases: Array<[unknown, () => void]> = [
      [{ kind: "anonymous" }, () => {}],
      [{ kind: "unavailable" }, () => {}],
      [
        signedIn("user-1"),
        () =>
          getOrCreateCustomer.mockResolvedValue({
            userId: "user-1",
            customerId: "cust-1",
          }),
      ],
      [
        signedIn("user-1"),
        () => getOrCreateCustomer.mockRejectedValue(new Error("down")),
      ],
    ];
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const [actor, arrange] of cases) {
      readShopActor.mockResolvedValue(actor);
      arrange();
      const response = await handleCustomerRequest(
        request("/api/v1/identity/customer"),
      );
      await expect(
        conformsToContract("/api/v1/identity/customer", "get", response),
      ).resolves.toBeDefined();
    }
  });

  it("documents the 503 the session endpoint returns", async () => {
    readShopActor.mockResolvedValue({ kind: "unavailable" });
    const response = await handleSessionRequest(
      request("/api/v1/identity/session"),
    );
    await expect(
      conformsToContract("/api/v1/identity/session", "get", response),
    ).resolves.toBeDefined();
  });

  it("rejects a response that is not in the contract", async () => {
    await expect(
      conformsToContract(
        "/api/v1/identity/session",
        "get",
        Response.json({ data: { userId: "u1" } }),
      ),
    ).rejects.toThrow("emailVerified: missing");
    await expect(
      conformsToContract(
        "/api/v1/identity/session",
        "get",
        Response.json({}, { status: 418 }),
      ),
    ).rejects.toThrow("status 418 is not in the contract");
  });
});
