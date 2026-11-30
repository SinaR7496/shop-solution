import { describe, expect, it } from "vitest";
import { paidOrderSchema } from "../schemas/paid-order.schema";
import { examplePaidOrder } from "../utils/example-paid-order";
import {
  SHIPPING_PRODUCT_ID,
  lineDescription,
  toAccountingOrder,
} from "../utils/to-accounting-order";

const parse = (input: unknown) => paidOrderSchema.parse(input);

describe("paid order -> Accounting API body (contract 0.5.0)", () => {
  const body = toAccountingOrder(parse(examplePaidOrder));

  it("sends a VAT-inclusive order with the order and customer IDs as they are", () => {
    expect(body).toMatchObject({
      order_id: "cm4x0k2a90000abcd1234efgh",
      customer_id: "cm4x0k2a90002abcd1234cust",
      currency: "EUR",
      prices_include_vat: true,
    });
  });

  it("maps every line, keeping the stored discount and checkout's VAT", () => {
    expect(body.items[0]).toEqual({
      product_id: "cm4x0k2a90003abcd1234lin1",
      description: "Merino jumper (M)",
      quantity: 1,
      unit_price_gross_minor: 5_990,
      discount_gross_minor: 599,
      vat_category: "standard",
      tax_minor: 861,
      promotion_id: "PROMO-M1-10",
    });
    expect(body.items[1]).toEqual({
      product_id: "cm4x0k2a90004abcd1234lin2",
      description: "Paperback cookbook",
      quantity: 1,
      unit_price_gross_minor: 1_999,
      vat_category: "reduced",
      tax_minor: 131,
      seller_id: "SEL-1",
      commission_basis_points: 1_200,
    });
  });

  it("adds shipping as its own standard-rate line", () => {
    expect(body.items[2]).toEqual({
      product_id: SHIPPING_PRODUCT_ID,
      description: "Shipping (STANDARD)",
      quantity: 1,
      unit_price_gross_minor: 499,
      vat_category: "standard",
    });
  });

  it("adds no shipping line for free shipping", () => {
    const free = toAccountingOrder(
      parse({ ...examplePaidOrder, shippingMinor: 0 }),
    );
    expect(free.items.map((i) => i.product_id)).not.toContain(
      SHIPPING_PRODUCT_ID,
    );
  });

  it("sends totals and the confirmed payment for Accounting to check", () => {
    expect(body.totals).toEqual({ tax_minor: 1_072, gross_minor: 7_889 });
    expect(body.payment).toEqual({
      payment_id: "cm4x0k2a90001abcd1234wxyz",
      amount_minor: 7_889,
      currency: "EUR",
      provider: "card-test",
      provider_reference: "ch_test_1",
      confirmed_at: "2026-11-30T10:15:00Z",
    });
  });

  it("sends no shipping address unless the order has one", () => {
    expect(body).not.toHaveProperty("shipping_address");
    const shipped = toAccountingOrder(
      parse({
        ...examplePaidOrder,
        shippingMethod: "EXPRESS",
        shippingAddress: {
          recipientName: "Lea Hoffmann",
          street: "Hauptstr. 5",
          postalCode: "94469",
          city: "Deggendorf",
          country: "DE",
        },
      }),
    );
    expect(shipped.shipping_address).toEqual({
      recipient_name: "Lea Hoffmann",
      street: "Hauptstr. 5",
      postal_code: "94469",
      city: "Deggendorf",
      country: "DE",
    });
    expect(shipped.shipping_method).toBe("EXPRESS");
    expect(shipped.items.at(-1)?.description).toBe("Shipping (EXPRESS)");
  });

  it("keeps descriptions within the API's 200 characters", () => {
    expect(lineDescription("x".repeat(150), "y".repeat(45))).toHaveLength(198);
    expect(lineDescription("x".repeat(300))).toHaveLength(200);
  });
});
