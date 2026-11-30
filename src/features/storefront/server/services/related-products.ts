/**
 * Related products — single entry point for the product page.
 *
 * Chooses where recommendations come from:
 *   - 'api'  → Search & Recommendations (src/services/search-recommendations-api.ts)
 *   - 'mock' → fixed preview list for UI development (src/data/recommendations)
 *
 * Set NEXT_PUBLIC_RELATED_PRODUCTS_SOURCE=api|mock. Development defaults to
 * 'mock' because the recommendation service does not know Storefront product
 * IDs yet. Production builds always use 'api', so mock data can never be
 * shown to customers as real recommendations.
 *
 * Marketplace integration: once products and recommendations share
 * Marketplace product IDs, pass that ID as `productId` and switch to 'api'.
 * No ID mapping is done here or anywhere else.
 */

import { getSimilarProducts } from "@/features/storefront/server/services/search-recommendations-api";
import type { SimilarProductsResult } from "@/features/storefront/types/recommendation";

export type RelatedProductsSource = "api" | "mock";

export type RelatedProductsResult = SimilarProductsResult & {
  source: RelatedProductsSource;
};

export function relatedProductsSource(): RelatedProductsSource {
  if (process.env.NODE_ENV === "production") return "api";
  return process.env.NEXT_PUBLIC_RELATED_PRODUCTS_SOURCE === "api"
    ? "api"
    : "mock";
}

/** Never throws; failures come back as `status: 'error'`. */
export async function loadRelatedProducts(
  productId: string,
  limit: number,
): Promise<RelatedProductsResult> {
  const source = relatedProductsSource();

  if (process.env.NODE_ENV === "production" || source === "api") {
    return { source: "api", ...(await getSimilarProducts(productId, limit)) };
  }

  try {
    // Loaded on demand so production bundles never contain the preview data
    const { fetchMockRelatedProducts } =
      await import("@/features/storefront/data/recommendations");
    const items = await fetchMockRelatedProducts(productId, limit);
    return { source, status: "ok", items };
  } catch (err) {
    return {
      source,
      status: "error",
      message: err instanceof Error ? err.message : String(err),
    };
  }
}
