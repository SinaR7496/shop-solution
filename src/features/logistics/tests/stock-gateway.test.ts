import { describe, it, expect } from "vitest";
import {
  productIdSchema,
  reserveSchema,
  setStockSchema,
} from "../schemas/gateway.schema";

describe("Stock gateway schemas (contract 1.4.0)", () => {
  const line = { productId: "AA", quantity: 4 };
  it("accepts a reservation of a pack of 4 batteries", () => {
    expect(
      reserveSchema.safeParse({ orderId: "O-1001", lines: [line] }).success,
    ).toBe(true);
  });
  it.each([
    [{ orderId: "O-1" }],
    [{ orderId: "O-1", lines: [] }],
    [{ orderId: "X-1", lines: [line] }],
    [{ orderId: "O-1", lines: [{ productId: "AA", quantity: 0 }] }],
    [{ orderId: "O-1", lines: [{ productId: "AA", quantity: 1.5 }] }],
    [{ orderId: "O-1", lines: [{ ...line, extra: 1 }] }],
  ])("rejects %j", (body) => {
    expect(reserveSchema.safeParse(body).success).toBe(false);
  });
  it("accepts only whole, non-negative on-hand values", () => {
    expect(setStockSchema.safeParse({ onHand: 0 }).success).toBe(true);
    expect(setStockSchema.safeParse({ onHand: -1 }).success).toBe(false);
    expect(setStockSchema.safeParse({ onHand: 2.5 }).success).toBe(false);
    expect(setStockSchema.safeParse({}).success).toBe(false);
  });
  it("keeps product ids to one safe path segment", () => {
    expect(productIdSchema.safeParse("M1").success).toBe(true);
    expect(productIdSchema.safeParse("../x").success).toBe(false);
    expect(productIdSchema.safeParse("reservations/x").success).toBe(false);
  });
});
