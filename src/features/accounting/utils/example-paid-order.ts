import type { PaidOrderInput } from "../schemas/paid-order.schema";

// The paid order used by the docs page, the demo button and the tests: one story.
//   Merino jumper (M) 59.90 with Marketing's 10 % off (5.99)  -> 53.91, VAT 19 % 8.61
//   Paperback cookbook 19.99 from a Marketplace seller, 7 %    -> 19.99, VAT 1.31,
//     commission 12 % = 2.40, payout 17.59
//   Shipping STANDARD 4.99                                      -> 4.99,  VAT 0.80
//   Total 78.89, VAT 10.72 (VAT per line, rounded half up).
// Expected values from .claude/skills/accounting-tests/scripts/expected.py (share).

export const EXAMPLE_TOTALS = { taxTotalMinor: 1072, grandTotalMinor: 7889 };

export const examplePaidOrder = {
  orderId: "cm4x0k2a90000abcd1234efgh",
  customerId: "cm4x0k2a90002abcd1234cust",
  currency: "EUR",
  lines: [
    {
      orderLineId: "cm4x0k2a90003abcd1234lin1",
      productName: "Merino jumper",
      variantLabel: "M",
      quantity: 1,
      unitPriceMinor: 5990,
      taxRateBasisPoints: 1900,
      taxMinor: 861,
      discountMinor: 599,
      promotionId: "PROMO-M1-10",
    },
    {
      orderLineId: "cm4x0k2a90004abcd1234lin2",
      productName: "Paperback cookbook",
      quantity: 1,
      unitPriceMinor: 1999,
      taxRateBasisPoints: 700,
      taxMinor: 131,
      sellerId: "SEL-1",
      commissionBasisPoints: 1200,
    },
  ],
  shippingMinor: 499,
  shippingMethod: "STANDARD",
  totals: EXAMPLE_TOTALS,
  payment: {
    paymentId: "cm4x0k2a90001abcd1234wxyz",
    status: "CONFIRMED",
    amountMinor: 7889,
    provider: "card-test",
    providerReference: "ch_test_1",
    confirmedAt: "2026-11-30T10:15:00Z",
  },
} satisfies PaidOrderInput;

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

/** An ID in the shape the shared schema generates (cuid): "c" + 24 lowercase letters/digits. */
export function newCuidLikeId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return "c" + Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

/** The example with fresh order, line, customer and payment IDs, for the demo button. */
export function demoPaidOrder(now = new Date()): PaidOrderInput {
  return {
    ...examplePaidOrder,
    orderId: newCuidLikeId(),
    customerId: newCuidLikeId(),
    lines: examplePaidOrder.lines.map((line) => ({
      ...line,
      orderLineId: newCuidLikeId(),
    })),
    payment: {
      ...examplePaidOrder.payment,
      paymentId: newCuidLikeId(),
      providerReference: `ch_demo_${now.getTime()}`,
      confirmedAt: now.toISOString(),
    },
  };
}
