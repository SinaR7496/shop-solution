"use client";

/**
 * DiscountCodeBox — ui-spec §3.4 / §3.5 Step 3 / §6
 *
 * Discount code field with Apply button, used in the cart and in checkout.
 * The applied code is stored with the cart, so a code entered in the cart is
 * already active in checkout. A code only applies after the customer has
 * entered and submitted it.
 */

import { useId, useState } from "react";
import { DiscountReasonCode } from "@/features/storefront/data/discounts";
import { mockLoggedInCustomer } from "@/features/storefront/data/checkout";
import { getAttributionToken } from "@/features/storefront/utils/attribution";
import {
  CartSummary,
  setCartDiscount,
} from "@/features/storefront/utils/cart-store";
import { validateDiscountCode } from "@/features/storefront/utils/mock-api";
import { authClient } from "@/features/admin-identity";
import { formatCurrency } from "@/features/storefront/utils/pricing";

/** User-facing texts per Marketing `reasonCode` (ui-spec §6 & contracts/marketing.yaml). */
const REASON_MESSAGES: Record<DiscountReasonCode, string> = {
  code_not_found:
    "This discount code does not exist. Please check your spelling.",
  code_inactive: "This discount code is currently inactive.",
  code_not_started: "This discount code is not valid yet.",
  code_expired: "This discount code has expired.",
  currency_mismatch: "This discount code cannot be used for EUR orders.",
  min_order_not_reached:
    "Your order subtotal does not meet the minimum amount required for this code.",
  no_eligible_items:
    "This discount code does not apply to any items in your cart.",
  usage_limit_reached: "This discount code has reached its usage limit.",
  customer_limit_reached:
    "You have already reached the maximum uses for this discount code.",
};

export default function DiscountCodeBox({ summary }: { summary: CartSummary }) {
  const inputId = useId();
  const errorId = useId();
  const [input, setInput] = useState("");
  const [isValidating, setIsValidating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: session } = authClient.useSession();
  const isLoggedIn = Boolean(session?.user);
  const {
    discountCode,
    discount,
    discountAmount,
    subtotal,
    shippingCost,
    items,
  } = summary;

  const handleApply = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isValidating) return;

    const code = input
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_]/g, "");
    if (!code) {
      setError("Please enter a discount code.");
      return;
    }

    setIsValidating(true);
    setError(null);
    try {
      const customerId = isLoggedIn ? mockLoggedInCustomer.customerId : null;
      const attributionToken = getAttributionToken();
      const result = await validateDiscountCode(
        code,
        subtotal,
        shippingCost,
        items,
        customerId,
        attributionToken,
      );
      if (result.valid) {
        setCartDiscount(code, result);
        setInput("");
      } else {
        const message =
          (result.reasonCode && REASON_MESSAGES[result.reasonCode]) ||
          "This discount code is not valid.";
        setError(message);
      }
    } catch {
      setError("Could not validate discount code. Please try again.");
    } finally {
      setIsValidating(false);
    }
  };

  return (
    <div className="card p-6">
      <h2
        className="text-base font-bold mb-3"
        style={{ color: "var(--color-text-main)" }}
      >
        Discount code
      </h2>

      {discountCode ? (
        <div
          className="flex flex-wrap items-center justify-between gap-2 p-3"
          style={{
            background: "var(--color-primary-subtle)",
            border: "1px solid var(--color-frame)",
            borderRadius: "var(--radius)",
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="text-xs font-bold px-2.5 py-0.5"
              style={{
                background: "var(--color-primary)",
                color: "var(--color-primary-fg)",
                borderRadius: "var(--radius)",
              }}
            >
              {discountCode}
            </span>
            {discount?.valid ? (
              <span
                className="text-xs font-semibold"
                style={{ color: "var(--color-success)" }}
              >
                {/* A shipping-only code deducts nothing until a shipping method is chosen */}
                {discountAmount > 0
                  ? `✓ −${formatCurrency(discountAmount)} applied to your order`
                  : "✓ Applied — your shipping cost will be deducted at checkout"}
              </span>
            ) : (
              <span
                className="text-xs font-semibold"
                style={{ color: "var(--color-error)" }}
              >
                ⚠ Not applied:{" "}
                {REASON_MESSAGES[discount?.reasonCode ?? "code_not_found"]}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setCartDiscount(null, null)}
            className="text-xs font-semibold underline"
            style={{ color: "var(--color-error)" }}
          >
            Remove<span className="sr-only"> discount code {discountCode}</span>
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleApply}
          noValidate
          aria-busy={isValidating}
          className="flex flex-col gap-1.5"
        >
          <label htmlFor={inputId} className="sr-only">
            Enter your code
          </label>
          <div className="flex gap-2">
            <input
              id={inputId}
              type="text"
              autoComplete="off"
              pattern="[A-Za-z0-9_]*"
              value={input}
              onChange={(event) => {
                const sanitized = event.target.value
                  .toUpperCase()
                  .replace(/[^A-Z0-9_]/g, "");
                setInput(sanitized);
                if (error) setError(null);
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              className="field-input flex-1 uppercase"
            />
            <button
              type="submit"
              disabled={isValidating}
              className="btn btn-primary"
            >
              {isValidating ? "Checking…" : "Apply"}
            </button>
          </div>
          <div role="alert">
            {error && (
              <p id={errorId} className="field-error">
                ⚠ {error}
              </p>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
