"use client";

/**
 * QuantityControl — ui-spec §3.3 / §6
 *
 * Number field with − / + buttons, used on the product page and in the cart.
 * Minimum 1 (the − button is disabled at 1); a non-numeric entry reverts to
 * the last valid value.
 */

import { useState } from "react";
import { MAX_QUANTITY } from "@/features/storefront/utils/cart-store";

export default function QuantityControl({
  value,
  onChange,
  label,
  max = MAX_QUANTITY,
  decreaseTabIndex = 0,
  increaseTabIndex = 0,
  inputTabIndex = 0,
  decreaseDataAttr,
  increaseDataAttr,
  onDecreaseKeyDown,
  onIncreaseKeyDown,
  onDecreaseFocus,
  onIncreaseFocus,
}: {
  value: number;
  onChange: (quantity: number) => void;
  /** Accessible name, e.g. "Quantity for Cotton T-Shirt" */
  label: string;
  max?: number;
  decreaseTabIndex?: number;
  increaseTabIndex?: number;
  inputTabIndex?: number;
  decreaseDataAttr?: string;
  increaseDataAttr?: string;
  onDecreaseKeyDown?: (event: React.KeyboardEvent<HTMLButtonElement>) => void;
  onIncreaseKeyDown?: (event: React.KeyboardEvent<HTMLButtonElement>) => void;
  onDecreaseFocus?: () => void;
  onIncreaseFocus?: () => void;
}) {
  // Text while the customer is typing; null when the field shows `value`
  const [draft, setDraft] = useState<string | null>(null);

  const commitDraft = () => {
    if (draft === null) return;
    if (/^\d+$/.test(draft.trim())) {
      onChange(Math.min(max, Math.max(1, Number.parseInt(draft, 10))));
    }
    setDraft(null);
  };

  const isDecreaseDisabled = value <= 1;
  const isIncreaseDisabled = value >= max;

  return (
    <div
      className="inline-flex items-center"
      style={{
        border: "1px solid var(--color-frame)",
        borderRadius: "var(--radius)",
        background: "var(--color-canvas)",
      }}
    >
      <button
        type="button"
        aria-label={`Decrease ${label.toLowerCase()}`}
        aria-disabled={isDecreaseDisabled}
        tabIndex={decreaseTabIndex}
        data-cart-grid={decreaseDataAttr}
        onClick={() => {
          if (!isDecreaseDisabled) onChange(value - 1);
        }}
        onKeyDown={onDecreaseKeyDown}
        onFocus={onDecreaseFocus}
        className="qty-btn"
        style={{
          borderTopLeftRadius: "var(--radius)",
          borderBottomLeftRadius: "var(--radius)",
        }}
      >
        −
      </button>
      <input
        type="text"
        inputMode="numeric"
        aria-label={label}
        tabIndex={inputTabIndex}
        value={draft ?? String(value)}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commitDraft}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commitDraft();
          }
        }}
        className="w-12 py-2 text-sm text-center"
        style={{
          borderLeft: "1px solid var(--color-frame)",
          borderRight: "1px solid var(--color-frame)",
          color: "var(--color-text-main)",
        }}
      />
      <button
        type="button"
        aria-label={`Increase ${label.toLowerCase()}`}
        aria-disabled={isIncreaseDisabled}
        tabIndex={increaseTabIndex}
        data-cart-grid={increaseDataAttr}
        onClick={() => {
          if (!isIncreaseDisabled) onChange(value + 1);
        }}
        onKeyDown={onIncreaseKeyDown}
        onFocus={onIncreaseFocus}
        className="qty-btn"
        style={{
          borderTopRightRadius: "var(--radius)",
          borderBottomRightRadius: "var(--radius)",
        }}
      >
        +
      </button>
    </div>
  );
}
