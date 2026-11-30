"use client";

import React from "react";
import Image from "next/image";
import {
  CreditCardDetails,
  SavedPaymentMethod,
} from "@/features/storefront/types/checkout";
import CreditCardIcons from "@/features/storefront/components/CreditCardIcons";

export const CARD_BRAND_ICONS: Record<string, string> = {
  Visa: "/assets/icons/cards/visa.svg",
  Mastercard: "/assets/icons/cards/mastercard.svg",
  "American Express": "/assets/icons/cards/american-express.svg",
  Maestro: "/assets/icons/cards/maestro.svg",
  Discover: "/assets/icons/cards/discover.svg",
  "Diners Club": "/assets/icons/cards/diners.svg",
  generic: "/assets/icons/cards/visa.svg",
};

export function detectCardBrand(
  cardNumber: string,
):
  | "Visa"
  | "Mastercard"
  | "American Express"
  | "Maestro"
  | "Discover"
  | "Diners Club"
  | "generic" {
  const clean = cardNumber.replace(/\D/g, "");
  if (!clean) return "generic";
  if (/^4/.test(clean)) return "Visa";
  if (/^(5[1-5]|2[2-7])/.test(clean)) return "Mastercard";
  if (/^3[47]/.test(clean)) return "American Express";
  if (/^(50|5[6-9]|6)/.test(clean)) return "Maestro";
  if (/^(6011|65)/.test(clean)) return "Discover";
  if (/^(30[0-5]|36|38)/.test(clean)) return "Diners Club";
  return "generic";
}

export function formatCardNumber(value: string): string {
  const clean = value.replace(/\D/g, "").slice(0, 16);
  return clean.replace(/(\d{4})(?=\d)/g, "$1 ").trim();
}

export function formatExpiryDate(value: string): string {
  const clean = value.replace(/\D/g, "").slice(0, 4);
  if (clean.length >= 3) {
    return `${clean.slice(0, 2)}/${clean.slice(2)}`;
  }
  return clean;
}

export function validateCardDetails(
  card: CreditCardDetails,
): Partial<Record<keyof CreditCardDetails, string>> {
  const errors: Partial<Record<keyof CreditCardDetails, string>> = {};

  if (!card.cardholderName.trim()) {
    errors.cardholderName = "Name on card is required.";
  }

  const digits = card.cardNumber.replace(/\D/g, "");
  if (!digits) {
    errors.cardNumber = "Card number is required.";
  } else if (digits.length < 15 || digits.length > 19) {
    errors.cardNumber = "Please enter a valid card number.";
  }

  const expiryClean = card.expiryDate.replace(/\D/g, "");
  if (!expiryClean) {
    errors.expiryDate = "Expiration date is required.";
  } else if (expiryClean.length < 4) {
    errors.expiryDate = "Enter MM/YY (e.g. 12/28).";
  } else {
    const month = parseInt(expiryClean.slice(0, 2), 10);
    const year = parseInt(expiryClean.slice(2, 4), 10);
    if (month < 1 || month > 12) {
      errors.expiryDate = "Please enter a valid month (01–12).";
    } else {
      const now = new Date();
      const currentYear = now.getFullYear() % 100;
      const currentMonth = now.getMonth() + 1;
      if (
        year < currentYear ||
        (year === currentYear && month < currentMonth)
      ) {
        errors.expiryDate = "This card has expired.";
      }
    }
  }

  const cvvDigits = card.cvv.replace(/\D/g, "");
  if (!cvvDigits) {
    errors.cvv = "Security code is required.";
  } else if (cvvDigits.length < 3 || cvvDigits.length > 4) {
    errors.cvv = "Enter 3 or 4 digits.";
  }

  return errors;
}

export interface PaymentSectionProps {
  savedMethods?: SavedPaymentMethod[];
  selectedMethodId: string;
  onSelectMethodId: (id: string) => void;
  newCard: CreditCardDetails;
  onNewCardChange: (card: CreditCardDetails) => void;
  errors: Partial<Record<keyof CreditCardDetails, string>>;
  onClearError: (field: keyof CreditCardDetails) => void;
  isLoggedIn: boolean;
}

export default function PaymentSection({
  savedMethods = [],
  selectedMethodId,
  onSelectMethodId,
  newCard,
  onNewCardChange,
  errors,
  onClearError,
  isLoggedIn,
}: PaymentSectionProps) {
  const hasSaved = savedMethods.length > 0;
  const isEnteringNew = selectedMethodId === "new" || !hasSaved;
  const detectedBrand = detectCardBrand(newCard.cardNumber);
  const brandIcon = CARD_BRAND_ICONS[detectedBrand] || CARD_BRAND_ICONS.generic;

  const updateNewCard = <K extends keyof CreditCardDetails>(
    field: K,
    value: CreditCardDetails[K],
  ) => {
    onNewCardChange({ ...newCard, [field]: value });
    if (errors[field]) onClearError(field);
  };

  return (
    <div className="card p-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
        <div>
          <h3
            className="text-base font-bold"
            style={{ color: "var(--color-text-main)" }}
          >
            Payment Method
          </h3>
          <p className="text-xs" style={{ color: "var(--color-text-muted)" }}>
            All transactions are secure and encrypted.
          </p>
        </div>
        <span
          className="text-xs px-2.5 py-0.5 font-medium flex items-center gap-1"
          style={{
            background: "var(--color-success-subtle)",
            color: "var(--color-success)",
            borderRadius: "var(--radius)",
          }}
        >
          🔒 256-bit SSL encrypted
        </span>
      </div>

      {/* Saved payment options */}
      {hasSaved && (
        <fieldset className="flex flex-col gap-3">
          <legend
            className="text-sm font-semibold mb-1"
            style={{ color: "var(--color-text-main)" }}
          >
            Select a payment method
          </legend>

          {savedMethods.map((method) => {
            const isSelected = selectedMethodId === method.id;
            const icon =
              CARD_BRAND_ICONS[method.brand] || CARD_BRAND_ICONS.generic;

            return (
              <label
                key={method.id}
                className="flex items-center gap-3.5 p-3.5 cursor-pointer transition-colors"
                style={{
                  border: isSelected
                    ? "2px solid var(--color-primary)"
                    : "1px solid var(--color-frame)",
                  borderRadius: "var(--radius)",
                  background: isSelected
                    ? "var(--color-primary-subtle)"
                    : "transparent",
                }}
              >
                <input
                  type="radio"
                  name="payment-method-selection"
                  value={method.id}
                  checked={isSelected}
                  onChange={() => onSelectMethodId(method.id)}
                  style={{ accentColor: "var(--color-primary)" }}
                />
                <div
                  className="w-10 h-6 flex items-center justify-center bg-white rounded p-0.5 flex-shrink-0"
                  style={{ border: "1px solid var(--color-frame)" }}
                >
                  <Image
                    src={icon}
                    alt={method.brand}
                    width={34}
                    height={22}
                    className="object-contain"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="text-sm font-semibold truncate"
                      style={{ color: "var(--color-text-main)" }}
                    >
                      {method.brand} ending in •••• {method.last4}
                    </span>
                    {method.isDefault && (
                      <span
                        className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded"
                        style={{
                          background: "var(--color-neutral-100)",
                          color: "var(--color-text-muted)",
                        }}
                      >
                        Default
                      </span>
                    )}
                  </div>
                  <p
                    className="text-xs"
                    style={{ color: "var(--color-text-muted)" }}
                  >
                    Expires {method.expiry} • {method.cardholderName}
                  </p>
                </div>
              </label>
            );
          })}

          {/* Option: Enter a new card */}
          <label
            className="flex items-center gap-3.5 p-3.5 cursor-pointer transition-colors"
            style={{
              border: isEnteringNew
                ? "2px solid var(--color-primary)"
                : "1px solid var(--color-frame)",
              borderRadius: "var(--radius)",
              background: isEnteringNew
                ? "var(--color-primary-subtle)"
                : "transparent",
            }}
          >
            <input
              type="radio"
              name="payment-method-selection"
              value="new"
              checked={isEnteringNew}
              onChange={() => onSelectMethodId("new")}
              style={{ accentColor: "var(--color-primary)" }}
            />
            <span
              className="text-sm font-semibold"
              style={{ color: "var(--color-text-main)" }}
            >
              + Use a different card
            </span>
          </label>
        </fieldset>
      )}

      {/* Credit Card Details Form */}
      {isEnteringNew && (
        <div
          className="flex flex-col gap-4 p-4 rounded"
          style={{
            background: hasSaved
              ? "var(--color-surface-raised)"
              : "transparent",
            border: hasSaved ? "1px solid var(--color-frame)" : "none",
            borderRadius: "var(--radius)",
          }}
        >
          <div className="flex items-center justify-between">
            <span
              className="text-sm font-bold"
              style={{ color: "var(--color-text-main)" }}
            >
              {hasSaved ? "New card details" : "Credit / Debit Card details"}
            </span>
            <CreditCardIcons size="sm" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Cardholder Name */}
            <div className="sm:col-span-2 flex flex-col gap-1.5">
              <label
                htmlFor="card-name"
                className="text-sm font-semibold"
                style={{ color: "var(--color-text-main)" }}
              >
                Name on card{" "}
                <span
                  aria-hidden="true"
                  style={{ color: "var(--color-error)" }}
                >
                  *
                </span>
              </label>
              <input
                id="card-name"
                type="text"
                required
                autoComplete="cc-name"
                value={newCard.cardholderName}
                onChange={(e) =>
                  updateNewCard("cardholderName", e.target.value)
                }
                placeholder="e.g. Anna Schmidt"
                className="field-input"
                aria-invalid={errors.cardholderName ? true : undefined}
                aria-describedby={
                  errors.cardholderName ? "card-name-error" : undefined
                }
              />
              {errors.cardholderName && (
                <span id="card-name-error" className="field-error">
                  ⚠ {errors.cardholderName}
                </span>
              )}
            </div>

            {/* Card Number */}
            <div className="sm:col-span-2 flex flex-col gap-1.5">
              <label
                htmlFor="card-number"
                className="text-sm font-semibold"
                style={{ color: "var(--color-text-main)" }}
              >
                Card number{" "}
                <span
                  aria-hidden="true"
                  style={{ color: "var(--color-error)" }}
                >
                  *
                </span>
              </label>
              <div className="relative flex items-center">
                <input
                  id="card-number"
                  type="text"
                  required
                  autoComplete="cc-number"
                  inputMode="numeric"
                  value={newCard.cardNumber}
                  onChange={(e) =>
                    updateNewCard(
                      "cardNumber",
                      formatCardNumber(e.target.value),
                    )
                  }
                  placeholder="4242 •••• •••• 4242"
                  className="field-input w-full pr-12"
                  aria-invalid={errors.cardNumber ? true : undefined}
                  aria-describedby={
                    errors.cardNumber ? "card-number-error" : undefined
                  }
                />
                <div className="absolute right-2.5 flex items-center pointer-events-none">
                  <div
                    className="w-8 h-5 flex items-center justify-center bg-white rounded p-0.5 shadow-2xs"
                    style={{ border: "1px solid var(--color-frame)" }}
                  >
                    <Image
                      src={brandIcon}
                      alt={detectedBrand}
                      width={28}
                      height={18}
                      className="object-contain"
                    />
                  </div>
                </div>
              </div>
              {errors.cardNumber && (
                <span id="card-number-error" className="field-error">
                  ⚠ {errors.cardNumber}
                </span>
              )}
            </div>

            {/* Expiry Date */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="card-expiry"
                className="text-sm font-semibold"
                style={{ color: "var(--color-text-main)" }}
              >
                Expiration date{" "}
                <span
                  aria-hidden="true"
                  style={{ color: "var(--color-error)" }}
                >
                  *
                </span>
              </label>
              <input
                id="card-expiry"
                type="text"
                required
                autoComplete="cc-exp"
                inputMode="numeric"
                value={newCard.expiryDate}
                onChange={(e) =>
                  updateNewCard("expiryDate", formatExpiryDate(e.target.value))
                }
                placeholder="MM/YY"
                className="field-input"
                aria-invalid={errors.expiryDate ? true : undefined}
                aria-describedby={
                  errors.expiryDate ? "card-expiry-error" : undefined
                }
              />
              {errors.expiryDate && (
                <span id="card-expiry-error" className="field-error">
                  ⚠ {errors.expiryDate}
                </span>
              )}
            </div>

            {/* Security Code (CVV) */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="card-cvv"
                className="text-sm font-semibold"
                style={{ color: "var(--color-text-main)" }}
              >
                Security code (CVV){" "}
                <span
                  aria-hidden="true"
                  style={{ color: "var(--color-error)" }}
                >
                  *
                </span>
              </label>
              <input
                id="card-cvv"
                type="password"
                required
                autoComplete="cc-csc"
                inputMode="numeric"
                maxLength={4}
                value={newCard.cvv}
                onChange={(e) =>
                  updateNewCard(
                    "cvv",
                    e.target.value.replace(/\D/g, "").slice(0, 4),
                  )
                }
                placeholder="123"
                className="field-input"
                aria-invalid={errors.cvv ? true : undefined}
                aria-describedby={errors.cvv ? "card-cvv-error" : undefined}
              />
              {errors.cvv && (
                <span id="card-cvv-error" className="field-error">
                  ⚠ {errors.cvv}
                </span>
              )}
            </div>

            {/* Save Card Checkbox for Logged In Customers */}
            {isLoggedIn && (
              <div className="sm:col-span-2 pt-1">
                <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={newCard.saveForFuture ?? false}
                    onChange={(e) =>
                      updateNewCard("saveForFuture", e.target.checked)
                    }
                    style={{ accentColor: "var(--color-primary)" }}
                  />
                  <span style={{ color: "var(--color-text-main)" }}>
                    Save this card for future purchases
                  </span>
                </label>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
