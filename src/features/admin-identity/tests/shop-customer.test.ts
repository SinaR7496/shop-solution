import { beforeEach, describe, expect, it, vi } from "vitest";

const { readShopActor, findUnique } = vi.hoisted(() => ({
  readShopActor: vi.fn(),
  findUnique: vi.fn(),
}));
vi.mock("../server/services/shop-actor", () => ({ readShopActor }));
vi.mock("@/server/db", () => ({ db: { customer: { findUnique } } }));
import { resolveShopCustomer } from "../server/queries/shop-customer";

const actor = { userId: "verified-user", emailVerified: true };
beforeEach(() => {
  vi.resetAllMocks();
  readShopActor.mockResolvedValue({ kind: "authenticated", actor });
  findUnique.mockResolvedValue({ id: "canonical-customer" });
});

describe("read-only shop customer binding", () => {
  it("resolves the canonical customer only from the verified session user", async () => {
    const headers = new Headers({
      "x-user-id": "forged-user",
      "x-customer-id": "forged-customer",
    });
    expect(await resolveShopCustomer(headers)).toEqual({
      kind: "authenticated",
      actor,
      customerId: "canonical-customer",
    });
    expect(readShopActor).toHaveBeenCalledWith(headers);
    expect(findUnique).toHaveBeenCalledWith({
      where: { userId: "verified-user" },
      select: { id: true },
    });
  });

  it("returns a missing binding without provisioning a customer", async () => {
    findUnique.mockResolvedValue(null);
    expect(await resolveShopCustomer(new Headers())).toEqual({
      kind: "authenticated",
      actor,
      customerId: null,
    });
    expect(findUnique).toHaveBeenCalledOnce();
  });

  it.each(["anonymous", "unavailable"])(
    "does not read customer data when identity is %s",
    async (kind) => {
      readShopActor.mockResolvedValue({ kind });
      expect(await resolveShopCustomer(new Headers())).toEqual({ kind });
      expect(findUnique).not.toHaveBeenCalled();
    },
  );

  it("fails closed when the binding store fails", async () => {
    findUnique.mockRejectedValue(new Error("database unavailable"));
    expect(await resolveShopCustomer(new Headers())).toEqual({
      kind: "unavailable",
    });
  });
});
