"use client";

/**
 * Cart store — the customer's cart, kept in the browser.
 *
 * The cart lives in localStorage so it survives page navigation and reloads,
 * and is shared by the header badge, product page, cart and checkout.
 * Only product ids, variations and quantities are stored; names and prices
 * are always read from the product catalogue.
 * Replace the read/write functions with the Cart API once it is connected;
 * keep the hook and action names.
 */

import { useMemo, useSyncExternalStore } from "react";
import { getProductById } from "@/features/storefront/data/products";
import {
  CheckoutCartItem,
  VariantPair,
} from "@/features/storefront/types/checkout";
import { CartLine } from "@/features/storefront/types/product";
import {
  DiscountResult,
  evaluateDiscountCode,
} from "@/features/storefront/utils/mock-api";
import { includedVat, roundMoney } from "@/features/storefront/utils/pricing";

export const MAX_QUANTITY = 99;

export interface CartState {
  lines: CartLine[];
  /** Discount code the customer applied, shared by cart and checkout */
  discountCode: string | null;
  /** Authoritative validation result from Marketing API */
  appliedDiscount: DiscountResult | null;
}

const STORAGE_KEY = "storefront.cart";
const CHANGE_EVENT = "storefront:cart-change";
const EMPTY_CART: CartState = {
  lines: [],
  discountCode: null,
  appliedDiscount: null,
};

// useSyncExternalStore needs the same object back while nothing changed,
// so the parsed state is cached against the raw stored string.
let cachedRaw: string | null = null;
let cachedState: CartState = EMPTY_CART;

function clampQuantity(quantity: number): number {
  if (!Number.isFinite(quantity)) return 1;
  return Math.min(MAX_QUANTITY, Math.max(1, Math.floor(quantity)));
}

function parseState(raw: string | null): CartState {
  if (!raw) return EMPTY_CART;
  try {
    const parsed = JSON.parse(raw) as Partial<CartState>;
    const lines = Array.isArray(parsed.lines)
      ? parsed.lines
          .filter(
            (line) =>
              line &&
              typeof line.productId === "string" &&
              typeof line.lineId === "string",
          )
          .map((line) => ({
            lineId: line.lineId,
            productId: line.productId,
            variation:
              typeof line.variation === "string" ? line.variation : null,
            quantity: clampQuantity(Number(line.quantity)),
          }))
      : [];
    return {
      lines,
      discountCode:
        typeof parsed.discountCode === "string" ? parsed.discountCode : null,
      appliedDiscount:
        parsed.appliedDiscount &&
        typeof parsed.appliedDiscount === "object" &&
        typeof parsed.appliedDiscount.valid === "boolean"
          ? (parsed.appliedDiscount as DiscountResult)
          : null,
    };
  } catch {
    return EMPTY_CART; // unreadable data — start with an empty cart
  }
}

function readState(): CartState {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return cachedState; // storage blocked — the cart lives in memory for this page
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedState = parseState(raw);
  }
  return cachedState;
}

function writeState(next: CartState): void {
  cachedState = next;
  cachedRaw = JSON.stringify(next);
  try {
    window.localStorage.setItem(STORAGE_KEY, cachedRaw);
  } catch {
    // storage blocked — keep the in-memory copy
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange); // changes made in another tab
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------
export function addToCart(
  productId: string,
  variation: string | null,
  quantity: number,
): void {
  const state = readState();
  const lineId = `${productId}::${variation ?? ""}`;
  const existing = state.lines.find((line) => line.lineId === lineId);
  const lines = existing
    ? state.lines.map((line) =>
        line.lineId === lineId
          ? { ...line, quantity: clampQuantity(line.quantity + quantity) }
          : line,
      )
    : [
        ...state.lines,
        { lineId, productId, variation, quantity: clampQuantity(quantity) },
      ];
  writeState({ ...state, lines });
}

export function setLineQuantity(lineId: string, quantity: number): void {
  const state = readState();
  writeState({
    ...state,
    lines: state.lines.map((line) =>
      line.lineId === lineId
        ? { ...line, quantity: clampQuantity(quantity) }
        : line,
    ),
  });
}

export function removeLine(lineId: string): void {
  const state = readState();
  writeState({
    ...state,
    lines: state.lines.filter((line) => line.lineId !== lineId),
  });
}

export function setCartDiscount(
  code: string | null,
  appliedDiscount: DiscountResult | null = null,
): void {
  const state = readState();
  writeState({
    ...state,
    discountCode: code,
    appliedDiscount: code && appliedDiscount?.valid ? appliedDiscount : null,
  });
}

export function setCartDiscountCode(code: string | null): void {
  setCartDiscount(code, null);
}

export function clearCart(): void {
  writeState(EMPTY_CART);
}

// ---------------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------------
/** The stored cart, or `null` during server rendering and hydration (not read yet). */
export function useCart(): CartState | null {
  return useSyncExternalStore<CartState | null>(
    subscribe,
    readState,
    () => null,
  );
}

export interface CartSummary {
  items: CheckoutCartItem[];
  /** Sum of all quantities — the number on the header badge */
  itemCount: number;
  subtotal: number;
  discountCode: string | null;
  /** Result for `discountCode` against the current cart; null when no code is applied */
  discount: DiscountResult | null;
  /** Amount actually deducted (0 when there is no valid code) */
  discountAmount: number;
  shippingCost: number;
  /** VAT portion contained in `total` */
  vatAmount: number;
  total: number;
}

export function parseVariationPairs(variation?: string | null): VariantPair[] {
  if (!variation) return [];
  return variation
    .split(",")
    .map((part) => {
      const idx = part.indexOf(":");
      if (idx === -1) return { key: "Option", value: part.trim() };
      return {
        key: part.slice(0, idx).trim(),
        value: part.slice(idx + 1).trim(),
      };
    })
    .filter((p) => Boolean(p.key && p.value));
}

export function summariseCart(state: CartState, shippingCost = 0): CartSummary {
  const items: CheckoutCartItem[] = [];
  for (const line of state.lines) {
    const product = getProductById(line.productId);
    if (!product) continue; // product no longer in the catalogue
    const variants = parseVariationPairs(line.variation);
    items.push({
      itemId: line.lineId,
      productId: product.productId,
      categoryId: product.category,
      productName: product.name,
      sellerName: product.sellerName,
      thumbnailUrl: product.images[0],
      variation: line.variation,
      variants: variants.length > 0 ? variants : null,
      unitPrice: product.price,
      quantity: line.quantity,
      lineTotal: roundMoney(product.price * line.quantity),
    });
  }

  const subtotal = roundMoney(
    items.reduce((sum, item) => sum + item.lineTotal, 0),
  );
  let discount: DiscountResult | null = null;
  if (state.discountCode) {
    if (state.appliedDiscount && state.appliedDiscount.valid) {
      discount = state.appliedDiscount;
    } else {
      discount = evaluateDiscountCode(
        state.discountCode,
        subtotal,
        shippingCost,
      );
    }
  }
  const discountAmount = discount?.valid ? discount.discountTotal : 0;
  const total = roundMoney(
    Math.max(0, subtotal - discountAmount + shippingCost),
  );

  return {
    items,
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    subtotal,
    discountCode: state.discountCode,
    discount,
    discountAmount,
    shippingCost,
    vatAmount: includedVat(total),
    total,
  };
}

/** Cart items and totals, re-calculated whenever the cart changes; `null` until the cart has been read. */
export function useCartSummary(shippingCost = 0): CartSummary | null {
  const state = useCart();
  return useMemo(
    () => (state ? summariseCart(state, shippingCost) : null),
    [state, shippingCost],
  );
}
