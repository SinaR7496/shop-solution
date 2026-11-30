"use client";

/**
 * Wishlist store — customer's wishlist stored in the browser (localStorage).
 *
 * Provides reactive hooks and actions for adding, removing, and toggling
 * products in the wishlist. Updates across tabs and components via custom events.
 */

import { useMemo, useSyncExternalStore } from "react";
import { getProductById } from "@/features/storefront/data/products";
import { Product } from "@/features/storefront/types/product";

const STORAGE_KEY = "storefront.wishlist";
const CHANGE_EVENT = "storefront:wishlist-change";
const EMPTY_WISHLIST: string[] = [];

let cachedRaw: string | null = null;
let cachedState: string[] = EMPTY_WISHLIST;

function parseState(raw: string | null): string[] {
  if (!raw) return EMPTY_WISHLIST;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((id): id is string => typeof id === "string");
    }
    return EMPTY_WISHLIST;
  } catch {
    return EMPTY_WISHLIST;
  }
}

function readState(): string[] {
  if (typeof window === "undefined") return EMPTY_WISHLIST;
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return cachedState;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedState = parseState(raw);
  }
  return cachedState;
}

function writeState(next: string[]): void {
  cachedState = next;
  cachedRaw = JSON.stringify(next);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, cachedRaw);
    } catch {
      // ignore quota or disabled storage
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }
}

function subscribe(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export function addToWishlist(productId: string): void {
  const current = readState();
  if (!current.includes(productId)) {
    writeState([...current, productId]);
  }
}

export function removeFromWishlist(productId: string): void {
  const current = readState();
  writeState(current.filter((id) => id !== productId));
}

export function toggleWishlist(productId: string): boolean {
  const current = readState();
  const exists = current.includes(productId);
  if (exists) {
    removeFromWishlist(productId);
    return false;
  } else {
    addToWishlist(productId);
    return true;
  }
}

export function clearWishlist(): void {
  writeState(EMPTY_WISHLIST);
}

export function isInWishlist(productId: string): boolean {
  return readState().includes(productId);
}

// ---------------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------------

export function useWishlist(): string[] {
  return useSyncExternalStore<string[]>(
    subscribe,
    readState,
    () => EMPTY_WISHLIST,
  );
}

export function useWishlistCount(): number {
  const items = useWishlist();
  return items.length;
}

export function useIsInWishlist(productId: string): boolean {
  const items = useWishlist();
  return items.includes(productId);
}

export function useWishlistProducts(): Product[] {
  const items = useWishlist();
  return useMemo(() => {
    return items
      .map((id) => getProductById(id))
      .filter((p): p is Product => p !== undefined);
  }, [items]);
}
