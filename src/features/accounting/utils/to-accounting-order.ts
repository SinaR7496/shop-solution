import type { PaidOrder } from "../schemas/paid-order.schema";

// Maps Storefront's paid order (camelCase, shared schema names) to the Accounting API's
// POST /invoices body (snake_case, contract 0.5.0). Pure: no I/O, no money arithmetic.

const VAT_CATEGORY = { 1900: "standard", 700: "reduced" } as const;

/** product_id of the extra line that carries Order.shippingMinor. */
export const SHIPPING_PRODUCT_ID = "shipping";

export type AccountingOrderItem = {
  product_id: string;
  description: string;
  quantity: number;
  unit_price_gross_minor: number;
  discount_gross_minor?: number;
  vat_category: "standard" | "reduced";
  tax_minor?: number;
  promotion_id?: string;
  seller_id?: string;
  commission_basis_points?: number;
};

export type AccountingOrderBody = {
  order_id: string;
  customer_id: string;
  currency: "EUR";
  prices_include_vat: true;
  items: AccountingOrderItem[];
  totals: { tax_minor: number; gross_minor: number };
  payment: {
    payment_id: string;
    amount_minor: number;
    currency: "EUR";
    provider: string;
    provider_reference?: string;
    confirmed_at: string;
  };
  shipping_address?: {
    recipient_name: string;
    street: string;
    postal_code: string;
    city: string;
    country: string;
  };
  shipping_method?: "STANDARD" | "EXPRESS";
};

export function lineDescription(productName: string, variantLabel?: string) {
  return (
    variantLabel ? `${productName} (${variantLabel})` : productName
  ).slice(0, 200);
}

export function toAccountingOrder(order: PaidOrder): AccountingOrderBody {
  const items: AccountingOrderItem[] = order.lines.map((line) => ({
    product_id: line.orderLineId,
    description: lineDescription(line.productName, line.variantLabel),
    quantity: line.quantity,
    unit_price_gross_minor: line.unitPriceMinor,
    vat_category: VAT_CATEGORY[line.taxRateBasisPoints],
    ...(line.discountMinor > 0 && { discount_gross_minor: line.discountMinor }),
    ...(line.taxMinor !== undefined && { tax_minor: line.taxMinor }),
    ...(line.promotionId && { promotion_id: line.promotionId }),
    ...(line.sellerId && { seller_id: line.sellerId }),
    ...(line.commissionBasisPoints !== undefined && {
      commission_basis_points: line.commissionBasisPoints,
    }),
  }));
  if (order.shippingMinor > 0) {
    // Shipping is invoiced as its own line at the standard rate.
    items.push({
      product_id: SHIPPING_PRODUCT_ID,
      description: `Shipping (${order.shippingMethod ?? "STANDARD"})`,
      quantity: 1,
      unit_price_gross_minor: order.shippingMinor,
      vat_category: "standard",
    });
  }

  const { payment, shippingAddress } = order;
  return {
    order_id: order.orderId,
    customer_id: order.customerId,
    currency: order.currency,
    prices_include_vat: true,
    items,
    totals: {
      tax_minor: order.totals.taxTotalMinor,
      gross_minor: order.totals.grandTotalMinor,
    },
    payment: {
      payment_id: payment.paymentId,
      amount_minor: payment.amountMinor,
      currency: order.currency,
      provider: payment.provider,
      ...(payment.providerReference && {
        provider_reference: payment.providerReference,
      }),
      confirmed_at: payment.confirmedAt,
    },
    ...(shippingAddress && {
      shipping_address: {
        recipient_name: shippingAddress.recipientName,
        street: shippingAddress.street,
        postal_code: shippingAddress.postalCode,
        city: shippingAddress.city,
        country: shippingAddress.country,
      },
      shipping_method: order.shippingMethod ?? "STANDARD",
    }),
  };
}
