/**
 * Sale navigation — single entry point for the "Sale" item in the header navigation.
 *
 * Sale is owned by Marketing (campaigns, discounts, promotional information),
 * possibly combined with Marketplace product data. Storefront only presents
 * it: no discount calculation or promotion logic lives here (MODULE.md §5).
 *
 * Now: no sale page exists in Storefront and no Marketing contract for it is
 * available yet, so `href` is null and the bar shows "Sale" as coming soon
 * instead of linking to a broken or unrelated page.
 *
 * Marketing integration (once its OpenAPI is available):
 *   1. Add the Marketing client call in src/services/ or extend
 *      src/lib/marketing-api.ts, validating the response.
 *   2. Map it to SaleNavItem here, e.g. href = the Storefront route that lists
 *      the promotion, and keep `href: null` when no promotion is active or the
 *      call fails, so the item never points somewhere broken.
 * The header navigation does not change.
 */

import type { SaleNavItem } from "@/features/storefront/types/sale";

export async function loadSaleNavigation(): Promise<SaleNavItem> {
  return { label: "Sale", href: null };
}
