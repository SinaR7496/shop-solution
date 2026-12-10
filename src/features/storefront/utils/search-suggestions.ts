/**
 * Header search suggestions: real Marketplace offers from Search &
 * Recommendations' public search API (`GET /api/v1/search`), the same source
 * `/products?q=` uses. There is no fallback: when the API fails, the caller
 * shows an error, never demo products.
 */

import { useEffect, useState } from "react";

/** Characters needed before the header asks for suggestions. */
export const MIN_SUGGESTION_QUERY = 2;
/** Suggestions shown in the dropdown. */
export const SUGGESTION_LIMIT = 6;
/** Wait after the last keystroke before asking the API. */
export const SUGGESTION_DEBOUNCE_MS = 250;

export interface ProductSuggestion {
  productId: string;
  offerId: string;
  name: string;
  /** Category slug */
  category: string;
  /** EUR, VAT included (the offer's cheapest item) */
  price: number;
  image: string | null;
  inStock: boolean;
}

export type SuggestionState =
  | { status: "idle" }
  | { status: "loading"; query: string }
  | { status: "ok"; query: string; items: ProductSuggestion[]; total: number }
  | { status: "error"; query: string };

/** The search request for `query`, or null when it is too short to search. */
export function suggestionUrl(query: string): string | null {
  const q = query.trim();
  if (q.length < MIN_SUGGESTION_QUERY) return null;
  const params = new URLSearchParams({
    q,
    pageSize: String(SUGGESTION_LIMIT),
  });
  return `/api/v1/search?${params}`;
}

/**
 * Reads the search API's answer (`{ data: { items, total } }`). Returns null
 * for anything else, so a malformed answer is an error, not an empty result.
 * Items without a product ID or name are skipped.
 */
export function parseSuggestions(
  body: unknown,
): { items: ProductSuggestion[]; total: number } | null {
  if (!body || typeof body !== "object") return null;
  const data = (body as { data?: unknown }).data;
  if (!data || typeof data !== "object") return null;
  const { items, total } = data as { items?: unknown; total?: unknown };
  if (!Array.isArray(items)) return null;

  const parsed: ProductSuggestion[] = [];
  for (const raw of items) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    if (
      typeof item.productId !== "string" ||
      !item.productId ||
      typeof item.name !== "string" ||
      typeof item.priceMinor !== "number" ||
      !Number.isFinite(item.priceMinor)
    ) {
      continue;
    }
    const images = Array.isArray(item.imageUrls) ? item.imageUrls : [];
    parsed.push({
      productId: item.productId,
      offerId: typeof item.offerId === "string" ? item.offerId : item.productId,
      name: item.name,
      category: typeof item.category === "string" ? item.category : "",
      price: item.priceMinor / 100,
      image: typeof images[0] === "string" ? images[0] : null,
      inStock: item.availability !== "out_of_stock",
    });
  }
  return {
    items: parsed,
    total: typeof total === "number" ? total : parsed.length,
  };
}

/**
 * Suggestions for what the customer is typing: waits
 * `SUGGESTION_DEBOUNCE_MS` after the last keystroke, cancels the previous
 * request, and ignores answers for an older query.
 */
export function useProductSuggestions(query: string): SuggestionState {
  const url = suggestionUrl(query);
  const [state, setState] = useState<SuggestionState>({ status: "idle" });

  useEffect(() => {
    if (!url) return;
    const q = query.trim();
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setState({ status: "loading", query: q });
      try {
        const response = await fetch(url, {
          signal: controller.signal,
          headers: { Accept: "application/json" },
        });
        const parsed = response.ok
          ? parseSuggestions(await response.json())
          : null;
        if (controller.signal.aborted) return;
        setState(
          parsed
            ? { status: "ok", query: q, ...parsed }
            : { status: "error", query: q },
        );
      } catch {
        if (!controller.signal.aborted) setState({ status: "error", query: q });
      }
    }, SUGGESTION_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [url, query]);

  if (!url) return { status: "idle" };
  // Until the debounce fires, the previous answer would be for another query.
  if (state.status !== "idle" && state.query !== query.trim()) {
    return { status: "loading", query: query.trim() };
  }
  return state;
}
