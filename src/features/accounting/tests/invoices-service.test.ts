import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  receivePaidOrder,
  getInvoice,
  getInvoiceForOrder,
  listInvoices,
} from "../server/services/invoices";
import { examplePaidOrder } from "../utils/example-paid-order";

// The Accounting API's answer for the example order (contract 0.5.0, snake_case).
const apiInvoice = {
  invoice_id: "INV-cm4x0k2a90000abcd1234efgh",
  order_id: "cm4x0k2a90000abcd1234efgh",
  customer_id: "cm4x0k2a90002abcd1234cust",
  currency: "EUR",
  net_total_minor: 6_817,
  vat_total_minor: 1_072,
  gross_total_minor: 7_889,
  discount_total_minor: 599,
  prices_include_vat: true,
  payment_status: "paid",
  shipment: { status: "not_required", shipment_id: null, attempts: 0 },
  lines: [
    {
      product_id: "cm4x0k2a90004abcd1234lin2",
      description: "Paperback cookbook",
      quantity: 1,
      unit_price_net_minor: null,
      discount_net_minor: null,
      unit_price_gross_minor: 1_999,
      discount_gross_minor: 0,
      net_minor: 1_868,
      vat_rate_percent: 7,
      vat_minor: 131,
      gross_minor: 1_999,
      promotion_id: null,
      seller_id: "SEL-1",
      commission_basis_points: 1_200,
      commission_minor: 240,
    },
  ],
  payments: [
    {
      payment_id: "cm4x0k2a90001abcd1234wxyz",
      amount_minor: 7_889,
      currency: "EUR",
      provider: "card-test",
      provider_reference: "ch_test_1",
      confirmed_at: "2026-11-30T10:15:00Z",
    },
  ],
  seller_payouts: [
    {
      seller_id: "SEL-1",
      gross_minor: 1_999,
      commission_minor: 240,
      payout_minor: 1_759,
    },
  ],
  credit_notes: [],
};

const fetchMock = vi.fn();

function answer(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("ACCOUNTING_API_URL", "http://accounting.test/");
  vi.stubEnv("ACCOUNTING_API_TOKEN", "service-token-for-tests");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("receivePaidOrder", () => {
  it("posts the mapped order with the service token and returns the paid invoice", async () => {
    fetchMock.mockResolvedValue(answer(201, apiInvoice));
    const result = await receivePaidOrder(examplePaidOrder);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://accounting.test/invoices");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer service-token-for-tests");
    const sent = JSON.parse(init.body);
    expect(sent.payment.payment_id).toBe("cm4x0k2a90001abcd1234wxyz");
    expect(sent.items).toHaveLength(3);

    expect(result).toEqual({
      ok: true,
      data: expect.objectContaining({
        invoiceId: "INV-cm4x0k2a90000abcd1234efgh",
        paymentStatus: "paid",
        grossTotalMinor: 7_889,
        vatTotalMinor: 1_072,
        shipmentStatus: "not_required",
      }),
    });
    if (!result.ok) return;
    expect(result.data.lines[0]).toMatchObject({
      description: "Paperback cookbook",
      unitPriceMinor: 1_999,
      commissionMinor: 240,
    });
    expect(result.data.payments[0]).toEqual({
      paymentId: "cm4x0k2a90001abcd1234wxyz",
      amountMinor: 7_889,
      provider: "card-test",
      providerReference: "ch_test_1",
      confirmedAt: "2026-11-30T10:15:00Z",
    });
    expect(result.data.sellerPayouts).toEqual([
      {
        sellerId: "SEL-1",
        grossMinor: 1_999,
        commissionMinor: 240,
        payoutMinor: 1_759,
      },
    ]);
  });

  it("answers 422 with field errors and calls nobody for an invalid order", async () => {
    const result = await receivePaidOrder({
      ...examplePaidOrder,
      payment: { ...examplePaidOrder.payment, amountMinor: 1 },
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      ok: false,
      status: 422,
      code: "VALIDATION_ERROR",
      fieldErrors: { "payment.amountMinor": [expect.any(String)] },
    });
  });

  it.each([
    [409, "CONFLICT", "order already has invoice INV-1"],
    [
      422,
      "VALIDATION_ERROR",
      "totals.tax_minor 1071 differs from the invoice (1072)",
    ],
    [404, "NOT_FOUND", "not found"],
  ])("passes the Accounting service's %i on", async (status, code, message) => {
    fetchMock.mockResolvedValue(
      answer(status, { detail: message, error: { code, message } }),
    );
    expect(await receivePaidOrder(examplePaidOrder)).toEqual({
      ok: false,
      status,
      code,
      message,
    });
  });

  it("answers 503 when the Accounting service cannot be reached", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    expect(await receivePaidOrder(examplePaidOrder)).toMatchObject({
      ok: false,
      status: 503,
      code: "ACCOUNTING_UNAVAILABLE",
    });
  });

  it("answers 503 with a configuration hint when the service token is refused", async () => {
    fetchMock.mockResolvedValue(
      answer(401, { error: { code: "UNAUTHENTICATED", message: "x" } }),
    );
    const result = await receivePaidOrder(examplePaidOrder);
    expect(result).toMatchObject({ ok: false, status: 503 });
    if (!result.ok) expect(result.message).toContain("ACCOUNTING_API_TOKEN");
  });

  it("answers 502 when the service sends something unreadable", async () => {
    fetchMock.mockResolvedValue(answer(201, { invoice_id: 42 }));
    expect(await receivePaidOrder(examplePaidOrder)).toMatchObject({
      ok: false,
      status: 502,
      code: "ACCOUNTING_BAD_RESPONSE",
    });
  });

  it("sends no Authorization header when no token is configured", async () => {
    vi.stubEnv("ACCOUNTING_API_TOKEN", "");
    fetchMock.mockResolvedValue(answer(201, apiInvoice));
    await receivePaidOrder(examplePaidOrder);
    expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty(
      "Authorization",
    );
  });
});

describe("reading invoices", () => {
  const summary = {
    invoice_id: apiInvoice.invoice_id,
    order_id: apiInvoice.order_id,
    customer_id: apiInvoice.customer_id,
    currency: "EUR",
    gross_total_minor: 7_889,
    payment_status: "paid",
    shipment_status: "not_required",
    shipment_id: null,
    discount_total_minor: 599,
  };

  it("lists with the API's snake_case filters", async () => {
    fetchMock.mockResolvedValue(answer(200, { invoices: [summary] }));
    const result = await listInvoices({
      orderId: apiInvoice.order_id,
      paymentStatus: "paid",
    });
    expect(fetchMock.mock.calls[0][0]).toBe(
      `http://accounting.test/invoices?order_id=${apiInvoice.order_id}&payment_status=paid`,
    );
    expect(result).toEqual({
      ok: true,
      data: [
        {
          invoiceId: apiInvoice.invoice_id,
          orderId: apiInvoice.order_id,
          customerId: apiInvoice.customer_id,
          currency: "EUR",
          grossTotalMinor: 7_889,
          paymentStatus: "paid",
          shipmentStatus: "not_required",
        },
      ],
    });
  });

  it("rejects a filter that is not an order ID without calling the service", async () => {
    expect(await listInvoices({ orderId: "DROP TABLE" })).toMatchObject({
      ok: false,
      status: 422,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("finds the invoice of an order, or 404 when it has none (step l)", async () => {
    fetchMock
      .mockResolvedValueOnce(answer(200, { invoices: [summary] }))
      .mockResolvedValueOnce(answer(200, apiInvoice));
    const found = await getInvoiceForOrder(apiInvoice.order_id);
    expect(found).toMatchObject({ ok: true, data: { paymentStatus: "paid" } });
    expect(fetchMock.mock.calls[1][0]).toBe(
      `http://accounting.test/invoices/${apiInvoice.invoice_id}`,
    );

    fetchMock.mockResolvedValueOnce(answer(200, { invoices: [] }));
    expect(await getInvoiceForOrder("cm4x0k2a90009abcd1234none")).toMatchObject(
      { ok: false, status: 404, code: "NOT_FOUND" },
    );
  });

  it("refuses an invoice ID without INV- before calling the service", async () => {
    expect(await getInvoice("ORD-1")).toMatchObject({ ok: false, status: 422 });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
