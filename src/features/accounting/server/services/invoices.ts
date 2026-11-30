import "server-only";

import type { z } from "zod";
import {
  invoiceFilterSchema,
  invoiceIdSchema,
  paidOrderSchema,
  type InvoiceFilter,
} from "../../schemas/paid-order.schema";
import type {
  AccountingResult,
  Invoice,
  InvoiceSummary,
} from "../../types/invoice";
import { toAccountingOrder } from "../../utils/to-accounting-order";
import {
  callAccountingApi,
  invoiceListResponseSchema,
  invoiceResponseSchema,
} from "../repositories/accounting-api";

export function fieldErrorsOf(error: z.ZodError): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return fieldErrors;
}

function invalid(error: z.ZodError): AccountingResult<never> {
  return {
    ok: false,
    status: 422,
    code: "VALIDATION_ERROR",
    message: "The paid order is not valid.",
    fieldErrors: fieldErrorsOf(error),
  };
}

/**
 * Story steps f and k: Storefront tells Accounting that an order is paid (payment
 * CONFIRMED) by handing over the order and the payment. Storefront creates no invoice:
 * Accounting checks the order, creates the invoice (VAT per line, the invoice is binding)
 * and books the payment in one step. Nothing is created when anything is wrong.
 *
 * Results: ok with the paid invoice; 422 invalid order or totals/VAT/amount differ from
 * the invoice; 409 the order already has an invoice or the payment was already booked
 * (safe to treat as "done" after a retry: read it with getInvoiceForOrder); 503 Accounting
 * is not reachable (retry later; the payment stays confirmed).
 */
export async function receivePaidOrder(
  input: unknown,
): Promise<AccountingResult<Invoice>> {
  const parsed = paidOrderSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  return callAccountingApi("/invoices", invoiceResponseSchema, {
    method: "POST",
    body: toAccountingOrder(parsed.data),
  });
}

export async function listInvoices(
  filter: InvoiceFilter = {},
): Promise<AccountingResult<InvoiceSummary[]>> {
  const parsed = invoiceFilterSchema.safeParse(filter);
  if (!parsed.success) return invalid(parsed.error);
  const query = new URLSearchParams();
  if (parsed.data.orderId) query.set("order_id", parsed.data.orderId);
  if (parsed.data.customerId) query.set("customer_id", parsed.data.customerId);
  if (parsed.data.paymentStatus)
    query.set("payment_status", parsed.data.paymentStatus);
  const suffix = query.size ? `?${query}` : "";
  return callAccountingApi(`/invoices${suffix}`, invoiceListResponseSchema);
}

export async function getInvoice(
  invoiceId: string,
): Promise<AccountingResult<Invoice>> {
  const parsed = invoiceIdSchema.safeParse(invoiceId);
  if (!parsed.success) return invalid(parsed.error);
  return callAccountingApi(
    `/invoices/${encodeURIComponent(parsed.data)}`,
    invoiceResponseSchema,
  );
}

/** The invoice of one order (Storefront's order page, story step o), or 404. */
export async function getInvoiceForOrder(
  orderId: string,
): Promise<AccountingResult<Invoice>> {
  const listed = await listInvoices({ orderId });
  if (!listed.ok) return listed;
  const first = listed.data[0];
  if (!first)
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      message: `Order ${orderId} has no invoice.`,
    };
  return getInvoice(first.invoiceId);
}
