/**
 * Search & Recommendations — similar-products contract.
 * Source: https://shop-solution.vercel.app/docs/search-recommendations/openapi.yaml
 * (GET /api/v1/recommendations/similar, 200 response `data.items[]`).
 */

export type RecommendationAvailability = "in_stock" | "out_of_stock";

export interface RecommendationItem {
  offerId: string;
  productId: string;
  sellerId: string;
  name: string;
  category: string;
  /** Absolute image URLs; may be empty */
  imageUrls: string[];
  /** Price in euro cents, e.g. 2999 = €29.99 */
  priceMinor: number;
  currency: "EUR";
  availability: RecommendationAvailability;
}

/**
 * Outcome of a similar-products lookup.
 * - `ok`: the service knows the product (items may be empty)
 * - `not-found`: the service returned 404 PRODUCT_NOT_FOUND for this productId
 * - `error`: network failure, timeout, unexpected status or malformed body
 */
export type SimilarProductsResult =
  | { status: "ok"; items: RecommendationItem[] }
  | { status: "not-found" }
  | { status: "error"; message: string };
