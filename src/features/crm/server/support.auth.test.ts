import { beforeEach, describe, expect, it, vi } from "vitest";

const { resolveShopCustomer, checkShopPermission } = vi.hoisted(() => ({
  resolveShopCustomer: vi.fn(),
  checkShopPermission: vi.fn(),
}));
vi.mock("@/features/admin-identity/server", () => ({
  resolveShopCustomer,
  checkShopPermission,
}));
import {
  resolveCrmActor,
  requireCrmCustomerAccess,
  requireCrmPermission,
} from "./support.auth";

const actor = { userId: "session-user", emailVerified: true };
const headers = new Headers({ "x-user-id": "forged" });
beforeEach(() => {
  vi.resetAllMocks();
  resolveShopCustomer.mockResolvedValue({
    kind: "authenticated",
    actor,
    customerId: "my-customer",
  });
  checkShopPermission.mockResolvedValue({ kind: "forbidden" });
});

describe("CRM native-session authorization", () => {
  it("uses the verified actor and canonical binding with no assumed grants", async () => {
    expect(await resolveCrmActor(headers)).toEqual({
      userId: actor.userId,
      customerId: "my-customer",
      permissions: new Set(),
    });
    expect(checkShopPermission).toHaveBeenCalledTimes(5);
    expect(checkShopPermission).toHaveBeenCalledWith(
      headers,
      "customer_notes:write",
    );
  });

  it("reads live grants again and observes removal on the next operation", async () => {
    checkShopPermission.mockImplementation(async (_headers, permission) =>
      permission === "tickets:reply"
        ? { kind: "allowed", actor }
        : { kind: "forbidden" },
    );
    const first = await resolveCrmActor(headers);
    expect(first.permissions.has("tickets:reply")).toBe(true);
    checkShopPermission.mockResolvedValue({ kind: "forbidden" });
    const next = await resolveCrmActor(headers);
    expect(next.permissions.has("tickets:reply")).toBe(false);
    expect(() => requireCrmPermission(next, "tickets:reply")).toThrow(
      expect.objectContaining({ status: 403 }),
    );
  });

  it("allows own support only, and grants staff exactly the requested scope", async () => {
    const customer = await resolveCrmActor(headers);
    expect(() =>
      requireCrmCustomerAccess(customer, "my-customer"),
    ).not.toThrow();
    expect(() => requireCrmCustomerAccess(customer, "other-customer")).toThrow(
      expect.objectContaining({ status: 403 }),
    );
    expect(() => requireCrmPermission(customer, "tickets:reply")).toThrow(
      expect.objectContaining({ status: 403 }),
    );
    const staff = { userId: "staff", permissions: new Set(["tickets:read"]) };
    expect(() =>
      requireCrmCustomerAccess(staff, "other-customer"),
    ).not.toThrow();
    expect(() =>
      requireCrmCustomerAccess(staff, "other-customer", "tickets:write"),
    ).toThrow(expect.objectContaining({ status: 403 }));
  });

  it("does not grant self access without a customer binding", async () => {
    resolveShopCustomer.mockResolvedValue({
      kind: "authenticated",
      actor,
      customerId: null,
    });
    const unbound = await resolveCrmActor(headers);
    expect(unbound.customerId).toBeUndefined();
    expect(() => requireCrmCustomerAccess(unbound, "my-customer")).toThrow(
      expect.objectContaining({ status: 403 }),
    );
  });

  it.each([
    ["anonymous", 401],
    ["unavailable", 503],
  ] as const)("fails closed on %s identity", async (kind, status) => {
    resolveShopCustomer.mockResolvedValue({ kind });
    await expect(resolveCrmActor(headers)).rejects.toMatchObject({ status });
    expect(checkShopPermission).not.toHaveBeenCalled();
  });

  it.each([
    ["unauthenticated", 401],
    ["unavailable", 503],
  ] as const)(
    "denies a session revoked or unavailable during grant checks: %s",
    async (kind, status) => {
      checkShopPermission.mockResolvedValue({ kind });
      await expect(resolveCrmActor(headers)).rejects.toMatchObject({ status });
    },
  );

  it.each([
    { userId: "different-user", emailVerified: true },
    { userId: actor.userId, emailVerified: false },
  ])("rejects changed actors during authorization", async (changedActor) => {
    checkShopPermission.mockResolvedValue({
      kind: "allowed",
      actor: changedActor,
    });
    await expect(resolveCrmActor(headers)).rejects.toMatchObject({
      status: 503,
    });
  });

  it("maps unexpected authority exceptions to dependency failure", async () => {
    checkShopPermission.mockRejectedValue(new Error("authority failure"));
    await expect(resolveCrmActor(headers)).rejects.toMatchObject({
      status: 503,
    });
  });
});
