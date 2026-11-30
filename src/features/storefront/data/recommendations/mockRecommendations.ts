/**
 * MOCK related products — UI development only.
 *
 * Stand-in for Search & Recommendations `GET /api/v1/recommendations/similar`
 * so the Related Products section can be designed before Marketplace product
 * IDs are shared with the recommendation service. These are NOT
 * recommendations: the same fixed list is shown on every product page
 * (minus the product being viewed), with no ranking of any kind.
 *
 * Items use the real API item shape (`RecommendationItem`) so the UI renders
 * mock and live data through exactly the same code. They point at products
 * from the mock catalogue, so the cards link to pages that exist locally.
 * Never served in production builds: src/services/related-products.ts only
 * imports this file (dynamically) in development, so it is not bundled.
 */

import { mockProducts } from "@/features/storefront/data/products";
import type { RecommendationItem } from "@/features/storefront/types/recommendation";

/** Fixed preview selection: covers in stock, out of stock (P-6) and several categories. */
const PREVIEW_PRODUCT_IDS = ["P-2", "P-4", "P-6", "P-7", "P-11"];

/** Shown without images to preview the card's "No image available" placeholder. */
const PREVIEW_WITHOUT_IMAGE = new Set(["P-11"]);

export const mockRecommendationItems: RecommendationItem[] =
  PREVIEW_PRODUCT_IDS.flatMap((productId, index) => {
    const product = mockProducts.find((p) => p.productId === productId);
    if (!product) return [];
    return [
      {
        offerId: `mock-offer-${index + 1}`,
        productId: product.productId,
        sellerId: `mock-seller-${index + 1}`,
        name: product.name,
        category: product.category,
        imageUrls: PREVIEW_WITHOUT_IMAGE.has(productId)
          ? []
          : product.images.slice(0, 1),
        priceMinor: Math.round(product.price * 100),
        currency: "EUR",
        availability: product.inStock ? "in_stock" : "out_of_stock",
      },
    ];
  });

/**
 * Simulated recommendation call for the preview (0.6 s delay).
 * `?simulate=related-loading` stays loading, `related-empty` returns no items,
 * `related-error` rejects (same convention as src/lib/mock-api.ts).
 */
export async function fetchMockRelatedProducts(
  productId: string,
  limit: number,
): Promise<RecommendationItem[]> {
  const scenario =
    typeof window === "undefined"
      ? null
      : new URLSearchParams(window.location.search).get("simulate");
  if (scenario === "related-loading") return new Promise<never>(() => {});
  await new Promise((resolve) => setTimeout(resolve, 600));
  if (scenario === "related-error")
    throw new Error("Recommendations unavailable");
  if (scenario === "related-empty") return [];

  return mockRecommendationItems
    .filter((item) => item.productId !== productId)
    .slice(0, limit);
}
