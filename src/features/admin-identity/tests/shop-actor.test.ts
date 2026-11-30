import { beforeEach, describe, expect, it, vi } from "vitest";

const getSession = vi.fn();
const userHasPermission = vi.fn();
vi.mock("@/server/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("../server/repositories/grant-repository", () => ({
  userHasPermission,
}));

const { checkShopPermission, readShopActor } =
  await import("../server/services/shop-actor");

const headers = new Headers({ cookie: "better-auth.session_token=abc" });
const session = {
  session: { id: "s1", token: "secret-token", userId: "u1" },
  user: { id: "u1", emailVerified: true, email: "mod@example.test" },
};

beforeEach(() => {
  getSession.mockReset();
  userHasPermission.mockReset();
});

describe("readShopActor", () => {
  it("returns the minimal actor without the session token", async () => {
    getSession.mockResolvedValue(session);
    const result = await readShopActor(headers);
    expect(result).toEqual({
      kind: "authenticated",
      actor: { userId: "u1", emailVerified: true },
    });
    expect(JSON.stringify(result)).not.toContain("secret-token");
  });

  it("skips the cookie cache so a revoked session is seen at once", async () => {
    getSession.mockResolvedValue(null);
    await readShopActor(headers);
    expect(getSession).toHaveBeenCalledWith({
      headers,
      query: { disableCookieCache: true },
    });
  });

  it("is anonymous without a valid session (missing, expired, revoked)", async () => {
    getSession.mockResolvedValue(null);
    expect(await readShopActor(new Headers())).toEqual({ kind: "anonymous" });
  });

  it("is unavailable when the session store fails", async () => {
    getSession.mockRejectedValue(new Error("connection refused"));
    expect(await readShopActor(headers)).toEqual({ kind: "unavailable" });
  });
});

describe("checkShopPermission", () => {
  it("allows an actor whose role grants the permission", async () => {
    getSession.mockResolvedValue(session);
    userHasPermission.mockResolvedValue(true);
    expect(await checkShopPermission(headers, "offers:approve")).toEqual({
      kind: "allowed",
      actor: { userId: "u1", emailVerified: true },
    });
    expect(userHasPermission).toHaveBeenCalledWith("u1", "offers:approve");
  });

  it("forbids an actor without the grant, or after it was removed", async () => {
    getSession.mockResolvedValue(session);
    userHasPermission.mockResolvedValue(false);
    expect(await checkShopPermission(headers, "offers:approve")).toEqual({
      kind: "forbidden",
    });
  });

  it("is unauthenticated without a session and never reads grants", async () => {
    getSession.mockResolvedValue(null);
    expect(await checkShopPermission(headers, "offers:approve")).toEqual({
      kind: "unauthenticated",
    });
    expect(userHasPermission).not.toHaveBeenCalled();
  });

  it("uses only the session user, not a user id sent in the request", async () => {
    getSession.mockResolvedValue(session);
    userHasPermission.mockResolvedValue(true);
    const forged = new Headers(headers);
    forged.set("x-user-id", "admin-user");
    await checkShopPermission(forged, "roles:assign");
    expect(userHasPermission).toHaveBeenCalledWith("u1", "roles:assign");
  });

  it("forbids a permission name outside the catalogue", async () => {
    getSession.mockResolvedValue(session);
    const result = await checkShopPermission(
      headers,
      "roles:*" as unknown as "roles:read",
    );
    expect(result).toEqual({ kind: "forbidden" });
    expect(userHasPermission).not.toHaveBeenCalled();
  });

  it("is unavailable when the session store or the grant query fails", async () => {
    getSession.mockRejectedValue(new Error("down"));
    expect(await checkShopPermission(headers, "users:read")).toEqual({
      kind: "unavailable",
    });
    getSession.mockResolvedValue(session);
    userHasPermission.mockRejectedValue(new Error("down"));
    expect(await checkShopPermission(headers, "users:read")).toEqual({
      kind: "unavailable",
    });
  });
});
