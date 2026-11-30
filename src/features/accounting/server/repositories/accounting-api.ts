import "server-only";

import { z } from "zod";
import type {
  AccountingResult,
  Invoice,
  InvoiceSummary,
} from "../../types/invoice";

// The Accounting API (Python, src/features/accounting/api, contract 0.5.0) is where invoices
// live. This module is the only place that talks to it. ACCOUNTING_API_URL defaults to the
// local service; ACCOUNTING_API_TOKEN is the service token (ACCOUNTING_AUTH_MODE=token there).

type Env = Record<string, string | undefined>;

export function accountingApiConfig(env: Env = process.env) {
  return {
    baseUrl: (
      env.ACCOUNTING_API_URL?.trim() || "http://127.0.0.1:8003"
    ).replace(/\/+$/, ""),
    token: env.ACCOUNTING_API_TOKEN?.trim() || "",
    timeoutMs: 5000,
  };
}

const nullableString = z
  .string()
  .nullish()
  .transform((v) => v ?? null);
const nullableInt = z
  .int()
  .nullish()
  .transform((v) => v ?? null);

const lineSchema = z
  .object({
    product_id: z.string(),
    description: nullableString,
    quantity: z.int(),
    unit_price_gross_minor: nullableInt,
    discount_gross_minor: nullableInt,
    net_minor: z.int(),
    vat_rate_percent: z.int(),
    vat_minor: z.int(),
    gross_minor: z.int(),
    promotion_id: nullableString,
    seller_id: nullableString,
    commission_minor: nullableInt,
  })
  .transform((l) => ({
    productId: l.product_id,
    description: l.description,
    quantity: l.quantity,
    unitPriceMinor: l.unit_price_gross_minor,
    discountMinor: l.discount_gross_minor,
    netMinor: l.net_minor,
    vatRatePercent: l.vat_rate_percent,
    vatMinor: l.vat_minor,
    grossMinor: l.gross_minor,
    promotionId: l.promotion_id,
    sellerId: l.seller_id,
    commissionMinor: l.commission_minor,
  }));

const paymentStatus = z.enum(["open", "paid", "refunded"]);
const shipmentStatus = z.enum([
  "not_required",
  "awaiting_payment",
  "pending",
  "created",
  "rejected",
]);

export const invoiceResponseSchema = z
  .object({
    invoice_id: z.string(),
    order_id: z.string(),
    customer_id: nullableString,
    currency: z.string(),
    net_total_minor: z.int(),
    vat_total_minor: z.int(),
    gross_total_minor: z.int(),
    discount_total_minor: z.int().default(0),
    payment_status: paymentStatus,
    shipment: z.object({
      status: shipmentStatus,
      shipment_id: nullableString,
    }),
    lines: z.array(lineSchema),
    payments: z
      .array(
        z.object({
          payment_id: z.string(),
          amount_minor: z.int(),
          provider: nullableString,
          provider_reference: nullableString,
          confirmed_at: nullableString,
        }),
      )
      .default([]),
    seller_payouts: z
      .array(
        z.object({
          seller_id: z.string(),
          gross_minor: z.int(),
          commission_minor: z.int(),
          payout_minor: z.int(),
        }),
      )
      .default([]),
  })
  .transform((i): Invoice => ({
    invoiceId: i.invoice_id,
    orderId: i.order_id,
    customerId: i.customer_id,
    currency: i.currency,
    netTotalMinor: i.net_total_minor,
    vatTotalMinor: i.vat_total_minor,
    grossTotalMinor: i.gross_total_minor,
    discountTotalMinor: i.discount_total_minor,
    paymentStatus: i.payment_status,
    shipmentStatus: i.shipment.status,
    shipmentId: i.shipment.shipment_id,
    lines: i.lines,
    payments: i.payments.map((p) => ({
      paymentId: p.payment_id,
      amountMinor: p.amount_minor,
      provider: p.provider,
      providerReference: p.provider_reference,
      confirmedAt: p.confirmed_at,
    })),
    sellerPayouts: i.seller_payouts.map((s) => ({
      sellerId: s.seller_id,
      grossMinor: s.gross_minor,
      commissionMinor: s.commission_minor,
      payoutMinor: s.payout_minor,
    })),
  }));

export const invoiceListResponseSchema = z
  .object({
    invoices: z.array(
      z.object({
        invoice_id: z.string(),
        order_id: z.string(),
        customer_id: nullableString,
        currency: z.string(),
        gross_total_minor: z.int(),
        payment_status: paymentStatus,
        shipment_status: shipmentStatus,
      }),
    ),
  })
  .transform((body): InvoiceSummary[] =>
    body.invoices.map((i) => ({
      invoiceId: i.invoice_id,
      orderId: i.order_id,
      customerId: i.customer_id,
      currency: i.currency,
      grossTotalMinor: i.gross_total_minor,
      paymentStatus: i.payment_status,
      shipmentStatus: i.shipment_status,
    })),
  );

const errorBodySchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }).optional(),
  detail: z.unknown().optional(),
});

const UNAVAILABLE = {
  ok: false,
  status: 503,
  code: "ACCOUNTING_UNAVAILABLE",
  message:
    "The Accounting service is not reachable. Start it (python start.py in src/features/accounting/api) or check ACCOUNTING_API_URL.",
} as const;

/** One request to the Accounting API, answer parsed with `schema`. Never throws. */
export async function callAccountingApi<T>(
  path: string,
  schema: z.ZodType<T>,
  init: { method?: "GET" | "POST"; body?: unknown } = {},
  env: Env = process.env,
): Promise<AccountingResult<T>> {
  const { baseUrl, token, timeoutMs } = accountingApiConfig(env);
  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: init.method ?? "GET",
      headers: {
        Accept: "application/json",
        ...(init.body !== undefined && { "Content-Type": "application/json" }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    return UNAVAILABLE;
  }

  const payload: unknown = await response.json().catch(() => null);
  if (response.ok) {
    const parsed = schema.safeParse(payload);
    return parsed.success
      ? { ok: true, data: parsed.data }
      : {
          ok: false,
          status: 502,
          code: "ACCOUNTING_BAD_RESPONSE",
          message:
            "The Accounting service sent an answer this app cannot read.",
        };
  }

  const error = errorBodySchema.safeParse(payload);
  const message =
    (error.success && error.data.error?.message) ||
    `The Accounting service answered ${response.status}.`;
  if (response.status === 404)
    return { ok: false, status: 404, code: "NOT_FOUND", message };
  if (response.status === 409)
    return { ok: false, status: 409, code: "CONFLICT", message };
  if (response.status === 422)
    return { ok: false, status: 422, code: "VALIDATION_ERROR", message };
  // 401/403 mean this app's service token is wrong: a configuration problem, not the user's.
  return {
    ok: false,
    status: 503,
    code: "ACCOUNTING_UNAVAILABLE",
    message:
      response.status === 401 || response.status === 403
        ? "The Accounting service refused this app's service token. Check ACCOUNTING_API_TOKEN on both sides."
        : message,
  };
}
