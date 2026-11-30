import { describe, expect, it } from "vitest";
import { paidOrderSchema } from "../schemas/paid-order.schema";
import {
  EXAMPLE_TOTALS,
  demoPaidOrder,
  examplePaidOrder,
} from "../utils/example-paid-order";

// Expected cents from .claude/skills/accounting-tests/scripts/expected.py (share <gross> <rate> <100+rate>):
//   5391 at 19 % -> 861, 1999 at 7 % -> 131, 499 at 19 % -> 80.
type Order = typeof examplePaidOrder;
const withOrder = (patch: Partial<Order>) => ({
  ...examplePaidOrder,
  ...patch,
});
const withLine = (patch: Record<string, unknown>) => ({
  ...examplePaidOrder,
  lines: [{ ...examplePaidOrder.lines[0], ...patch }],
});
const withPayment = (patch: Record<string, unknown>) => ({
  ...examplePaidOrder,
  payment: { ...examplePaidOrder.payment, ...patch },
});

function issuePaths(input: unknown) {
  const result = paidOrderSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => i.path.join("."));
}

describe("paid order from Storefront", () => {
  it("accepts the documented example", () => {
    expect(paidOrderSchema.safeParse(examplePaidOrder).success).toBe(true);
  });

  it("documents totals that are the sum of the per-line amounts", () => {
    expect(EXAMPLE_TOTALS).toEqual({
      taxTotalMinor: 861 + 131 + 80,
      grandTotalMinor: 5_990 - 599 + 1_999 + 499,
    });
    expect(examplePaidOrder.payment.amountMinor).toBe(7_889);
  });

  it("accepts a fresh demo order with cuid-shaped IDs", () => {
    const order = demoPaidOrder(new Date("2026-11-30T12:00:00Z"));
    expect(paidOrderSchema.safeParse(order).success).toBe(true);
    expect(order.orderId).toMatch(/^c[a-z0-9]{24}$/);
    expect(order.orderId).not.toBe(examplePaidOrder.orderId);
  });

  it("defaults a missing line discount to 0", () => {
    const parsed = paidOrderSchema.parse(examplePaidOrder);
    expect(parsed.lines[1].discountMinor).toBe(0);
  });

  it("rejects a payment that is not the grand total", () => {
    expect(issuePaths(withPayment({ amountMinor: 7_888 }))).toEqual([
      "payment.amountMinor",
    ]);
  });

  it("rejects an order whose payment is not confirmed yet", () => {
    expect(issuePaths(withPayment({ status: "PENDING" }))).toEqual([
      "payment.status",
    ]);
  });

  it("rejects unknown fields so typos never pass silently", () => {
    expect(issuePaths({ ...examplePaidOrder, grandTotal: 7_889 })).toEqual([
      "",
    ]);
    expect(issuePaths(withLine({ unitPrice: 59.9 }))).toContain("lines.0");
  });

  it.each([
    ["a float price", { unitPriceMinor: 59.9 }, "lines.0.unitPriceMinor"],
    [
      "an unknown VAT rate",
      { taxRateBasisPoints: 1600 },
      "lines.0.taxRateBasisPoints",
    ],
    ["quantity 0", { quantity: 0 }, "lines.0.quantity"],
    [
      "a discount above the line",
      { discountMinor: 5_991 },
      "lines.0.discountMinor",
    ],
    [
      "a promotion without discount",
      { discountMinor: 0 },
      "lines.0.promotionId",
    ],
    [
      "a rate without seller",
      { commissionBasisPoints: 1_200 },
      "lines.0.commissionBasisPoints",
    ],
    [
      "a rate above 100 %",
      { sellerId: "SEL-1", commissionBasisPoints: 10_001 },
      "lines.0.commissionBasisPoints",
    ],
    ["a negative VAT", { taxMinor: -1 }, "lines.0.taxMinor"],
    ["an empty product name", { productName: " " }, "lines.0.productName"],
  ])("rejects %s", (_name, patch, path) => {
    expect(issuePaths(withLine(patch))).toContain(path);
  });

  it.each([
    ["an order ID of another module", { orderId: "INV-1" }, "orderId"],
    ["another currency", { currency: "USD" }, "currency"],
    ["no lines", { lines: [] }, "lines"],
    ["negative shipping", { shippingMinor: -1 }, "shippingMinor"],
  ])("rejects %s", (_name, patch, path) => {
    expect(issuePaths(withOrder(patch as Partial<Order>))).toContain(path);
  });

  it.each([
    [
      "a payment ID of another module",
      { paymentId: "ORD-1" },
      "payment.paymentId",
    ],
    [
      "a date that is not ISO 8601",
      { confirmedAt: "30.11.2026" },
      "payment.confirmedAt",
    ],
    ["an empty provider", { provider: "" }, "payment.provider"],
  ])("rejects %s", (_name, patch, path) => {
    expect(issuePaths(withPayment(patch))).toContain(path);
  });

  it("accepts our ORD-/PAY- IDs as well as the shared cuids", () => {
    const order = withOrder({ orderId: "ORD-1042" });
    expect(
      paidOrderSchema.safeParse({
        ...order,
        payment: { ...order.payment, paymentId: "PAY-5001" },
      }).success,
    ).toBe(true);
  });

  it("checks a shipping address like Logistics does", () => {
    const address = {
      recipientName: "Lea Hoffmann",
      street: "Hauptstr. 5",
      postalCode: "94469",
      city: "Deggendorf",
      country: "DE",
    };
    expect(
      paidOrderSchema.safeParse({
        ...examplePaidOrder,
        shippingAddress: address,
      }).success,
    ).toBe(true);
    expect(
      issuePaths({
        ...examplePaidOrder,
        shippingAddress: { ...address, country: "de" },
      }),
    ).toEqual(["shippingAddress.country"]);
  });
});
