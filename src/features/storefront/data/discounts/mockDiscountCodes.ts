/**
 * Mock discount codes — stand-in for the rules owned by the Marketing module.
 *
 * Storefront never defines discount rules itself (ui-spec §9). These entries
 * only exist so that every `reasonCode` of Marketing's `ValidateResult` can be
 * shown in the UI before the real service is connected.
 */

export type DiscountReasonCode =
  | "code_not_found"
  | "code_inactive"
  | "code_not_started"
  | "code_expired"
  | "currency_mismatch"
  | "min_order_not_reached"
  | "no_eligible_items"
  | "usage_limit_reached"
  | "customer_limit_reached";

export interface MockDiscountRule {
  status: "active" | "inactive" | "not_started" | "expired";
  /** fixed: EUR amount · percent: % of the subtotal · shipping: waives the shipping cost */
  kind: "fixed" | "percent" | "shipping";
  value: number;
  /** Minimum subtotal in EUR for the code to apply */
  minOrder?: number;
}

export const mockDiscountCodes: Record<string, MockDiscountRule> = {
  WELCOME10: { status: "active", kind: "fixed", value: 10 },
  SPRING20: { status: "active", kind: "percent", value: 20 },
  FREESHIP: { status: "active", kind: "shipping", value: 0 },
  MIN150: { status: "active", kind: "fixed", value: 15, minOrder: 150 },
  EXPIRED5: { status: "expired", kind: "fixed", value: 5 },
  INACTIVE: { status: "inactive", kind: "fixed", value: 5 },
  COMINGSOON: { status: "not_started", kind: "fixed", value: 5 },
};
