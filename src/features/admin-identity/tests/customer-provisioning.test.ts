import { beforeEach, describe, expect, it, vi } from "vitest";

const findCustomerLink = vi.fn();
const insertCustomerLink = vi.fn();
vi.mock("../server/repositories/customer-repository", () => ({
  findCustomerLink,
  insertCustomerLink,
}));

const { getOrCreateCustomer } =
  await import("../server/services/customer-provisioning");

const link = { customerId: "c1", userId: "u1" };

beforeEach(() => {
  findCustomerLink.mockReset();
  insertCustomerLink.mockReset();
});

describe("getOrCreateCustomer", () => {
  it("creates the row when the user has none", async () => {
    findCustomerLink.mockResolvedValue(null);
    insertCustomerLink.mockResolvedValue(link);
    expect(await getOrCreateCustomer("u1")).toEqual(link);
    expect(insertCustomerLink).toHaveBeenCalledWith("u1");
  });

  it("returns an existing row and never writes", async () => {
    findCustomerLink.mockResolvedValue(link);
    expect(await getOrCreateCustomer("u1")).toEqual(link);
    expect(insertCustomerLink).not.toHaveBeenCalled();
  });

  it("re-reads the winner's row after losing the insert race", async () => {
    findCustomerLink.mockResolvedValueOnce(null).mockResolvedValueOnce(link);
    insertCustomerLink.mockResolvedValue(null);
    expect(await getOrCreateCustomer("u1")).toEqual(link);
    expect(findCustomerLink).toHaveBeenCalledTimes(2);
  });

  it("fails instead of returning nothing when the row vanished", async () => {
    findCustomerLink.mockResolvedValue(null);
    insertCustomerLink.mockResolvedValue(null);
    await expect(getOrCreateCustomer("u1")).rejects.toThrow();
  });

  it("propagates database errors", async () => {
    findCustomerLink.mockRejectedValue(new Error("connection refused"));
    await expect(getOrCreateCustomer("u1")).rejects.toThrow(
      "connection refused",
    );
  });
});
