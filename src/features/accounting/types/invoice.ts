// Accounting's invoice as the shared app shows it (camelCase). Built from the Accounting
// API's answer (snake_case, src/features/accounting/api/stufe4/openapi.yaml 0.5.0).

export type PaymentStatus = "open" | "paid" | "refunded";

export type ShipmentStatus =
  "not_required" | "awaiting_payment" | "pending" | "created" | "rejected";

export type InvoiceLine = {
  productId: string;
  description: string | null;
  quantity: number;
  /** Unit price incl. VAT (null for a net order). */
  unitPriceMinor: number | null;
  /** Discount on the whole line incl. VAT (null for a net order). */
  discountMinor: number | null;
  netMinor: number;
  vatRatePercent: number;
  vatMinor: number;
  grossMinor: number;
  promotionId: string | null;
  sellerId: string | null;
  commissionMinor: number | null;
};

export type InvoicePayment = {
  paymentId: string;
  amountMinor: number;
  provider: string | null;
  providerReference: string | null;
  confirmedAt: string | null;
};

export type SellerPayout = {
  sellerId: string;
  grossMinor: number;
  commissionMinor: number;
  payoutMinor: number;
};

export type Invoice = {
  invoiceId: string;
  orderId: string;
  customerId: string | null;
  currency: string;
  netTotalMinor: number;
  vatTotalMinor: number;
  grossTotalMinor: number;
  discountTotalMinor: number;
  paymentStatus: PaymentStatus;
  shipmentStatus: ShipmentStatus;
  shipmentId: string | null;
  lines: InvoiceLine[];
  payments: InvoicePayment[];
  sellerPayouts: SellerPayout[];
};

export type InvoiceSummary = Pick<
  Invoice,
  | "invoiceId"
  | "orderId"
  | "customerId"
  | "currency"
  | "grossTotalMinor"
  | "paymentStatus"
  | "shipmentStatus"
>;

/** Outcome of a call to Accounting; the status is the HTTP status the shared app answers with. */
export type AccountingResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      status: 404 | 409 | 422 | 502 | 503;
      code: string;
      message: string;
      fieldErrors?: Record<string, string[]>;
    };
