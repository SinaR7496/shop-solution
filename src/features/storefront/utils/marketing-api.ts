/**
 * Marketing Module API Client
 * Contract source: contracts/marketing.yaml (OpenAPI 3.1.0)
 *
 * Provides coupon code validation against Marketing's /discounts/validate endpoint.
 */

import { DiscountReasonCode } from "@/features/storefront/data/discounts";
import { CheckoutCartItem } from "@/features/storefront/types/checkout";

export const MARKETING_API_BASE =
  process.env.MARKETING_API_URL || "http://localhost:3000/api/v1/marketing";

export interface MarketingCartItemPayload {
  productId: string;
  categoryId?: string;
  offerId?: string;
  sellerId?: string;
  unitPrice: number;
  quantity: number;
}

export interface MarketingValidateRequest {
  code?: string;
  customerId?: string;
  attributionToken?: string;
  currency: string;
  items: MarketingCartItemPayload[];
}

export interface MarketingValidateItemResult {
  productId: string;
  discount: number;
}

export interface MarketingValidateResult {
  valid: boolean;
  reasonCode?: DiscountReasonCode;
  discountTotal: number;
  currency: string;
  campaignId: string | null;
  appliedBy?: "code" | "promotion" | null;
  promotionId?: string | null;
  promotion?: {
    promotionId: string;
    name: string;
    discountTotal: number;
    items: MarketingValidateItemResult[];
  };
  items: MarketingValidateItemResult[];
}

export interface MarketingPromotion {
  promotionId: string;
  name: string;
  description: string;
  type: "percent" | "fixed";
  value: number;
  productIds: string[];
  categoryIds: string[];
  validFrom: string;
  validTo: string;
}

export interface MarketingValidateResponse {
  data?: MarketingValidateResult;
  error?: {
    code: string;
    message: string;
    fieldErrors?: Record<string, string[]>;
  };
}

/**
 * Validates a discount code using Marketing's POST /discounts/validate endpoint.
 *
 * In browser environment: calls the same-origin Next.js proxy route `/api/v1/marketing/discounts/validate`
 * to avoid CORS issues.
 * In server / Node environment: calls MARKETING_API_BASE directly.
 */
export async function validateCouponWithMarketingApi(params: {
  code: string;
  items: CheckoutCartItem[];
  currency?: string;
  customerId?: string | null;
  attributionToken?: string;
}): Promise<MarketingValidateResult> {
  const isBrowser = typeof window !== "undefined";
  const endpoint = isBrowser
    ? "/api/v1/marketing/discounts/validate"
    : `${MARKETING_API_BASE}/discounts/validate`;

  const payload: MarketingValidateRequest = {
    code: params.code.trim(),
    currency: params.currency || "EUR",
    items: params.items.map((item) => ({
      productId: item.productId,
      categoryId: item.categoryId,
      offerId: item.offerId,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      sellerId: item.sellerName || undefined,
    })),
  };

  if (params.customerId) {
    payload.customerId = params.customerId;
  }
  if (params.attributionToken) {
    payload.attributionToken = params.attributionToken;
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorJson: MarketingValidateResponse = await response
      .json()
      .catch(() => ({}));
    const message =
      errorJson.error?.message || `Marketing API error (${response.status})`;
    throw new Error(message);
  }

  const json: MarketingValidateResponse = await response.json();
  if (!json.data) {
    throw new Error("Malformed response from Marketing API: missing data");
  }

  return json.data;
}

/**
 * Emits an order.placed CloudEvent 1.0 to the Marketing module
 * so redemptions and campaign attribution are recorded.
 * Schema: contracts/marketing-order-events.schema.json
 * Endpoint: POST /api/v1/marketing/events
 */
export async function recordOrderPlacedEvent(params: {
  orderId: string;
  customerId?: string | null;
  guestEmail?: string | null;
  items: CheckoutCartItem[];
  total: number;
  currency?: string;
  discountCode?: string | null;
  attributionToken?: string | null;
}): Promise<void> {
  const isBrowser = typeof window !== "undefined";
  const endpoint = isBrowser
    ? "/api/v1/marketing/events"
    : `${MARKETING_API_BASE}/events`;

  const eventId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `evt-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

  const orderPlacedData: {
    orderId: string;
    customerId?: string;
    guestEmail?: string;
    items: {
      productId: string;
      categoryId?: string;
      offerId?: string;
      sellerId?: string;
      unitPrice: number;
      quantity: number;
    }[];
    total: number;
    currency: string;
    discountCode?: string;
    attributionToken?: string;
  } = {
    orderId: params.orderId,
    items: params.items.map((i) => ({
      productId: i.productId,
      categoryId: i.categoryId,
      offerId: i.offerId,
      sellerId: i.sellerId || i.sellerName,
      unitPrice: i.unitPrice,
      quantity: i.quantity,
    })),
    total: params.total,
    currency: params.currency || "EUR",
  };

  if (params.customerId) {
    orderPlacedData.customerId = params.customerId;
  }
  if (params.guestEmail) {
    orderPlacedData.guestEmail = params.guestEmail;
  }
  if (params.discountCode) {
    orderPlacedData.discountCode = params.discountCode;
  }
  if (params.attributionToken) {
    orderPlacedData.attributionToken = params.attributionToken;
  }

  const eventPayload = {
    specversion: "1.0",
    type: "order.placed",
    source: "/storefront",
    id: eventId,
    time: new Date().toISOString(),
    data: orderPlacedData,
  };

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(eventPayload),
    });

    if (!response.ok) {
      console.warn(
        `[Marketing Integration] order.placed event returned HTTP ${response.status}`,
      );
    }
  } catch (err) {
    console.warn(
      "[Marketing Integration] Could not emit order.placed event:",
      err,
    );
  }
}

/**
 * Fetches currently active automatic promotions from Marketing.
 * Endpoint: GET /api/v1/marketing/promotions/active
 * Contract: contracts/marketing.yaml (MAR-21)
 */
export async function fetchActivePromotions(): Promise<MarketingPromotion[]> {
  const isBrowser = typeof window !== "undefined";
  const endpoint = isBrowser
    ? "/api/v1/marketing/promotions/active"
    : `${MARKETING_API_BASE}/promotions/active`;

  try {
    const response = await fetch(endpoint, {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (!response.ok) {
      return [];
    }

    const json = await response.json();
    return json.data || [];
  } catch (error) {
    console.warn(
      "[Marketing Integration] Could not fetch active promotions:",
      error,
    );
    return [];
  }
}
