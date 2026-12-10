"use server";

import { z } from "zod";
import { getProduct, MarketplaceError } from "@/features/marketplace/server";
import type { CartLineSnapshot } from "../../types/product";
import { cartSnapshot, toStorefrontProduct } from "../../utils/catalog-product";

const cartCatalogRefsSchema = z
  .array(
    z.object({
      productId: z.string().trim().min(1).max(128),
      offerItemId: z.string().trim().min(1).max(128),
    }),
  )
  .max(100);

/** A line no shop offers any more. */
export type CartCatalogItem = CartLineSnapshot | { offered: false };
const NOT_OFFERED = { offered: false } as const;

/**
 * Current name, price and stock of the Marketplace items in a cart, keyed by
 * `offerItemId`. Called by the cart and checkout pages so they never show a
 * stale price or sell an item that is gone.
 *
 * Public catalog data only (Marketplace's `getProduct`, the read behind the
 * product page), so no session is needed. An item missing from the answer
 * could not be checked right now; the page keeps what it has. Prices shown
 * here are for display: the order API reads them from Marketplace again.
 */
export async function getCartCatalogItems(
  refs: unknown,
): Promise<Record<string, CartCatalogItem>> {
  const parsed = cartCatalogRefsSchema.safeParse(refs);
  if (!parsed.success) return {};

  const result: Record<string, CartCatalogItem> = {};
  const productIds = [...new Set(parsed.data.map((ref) => ref.productId))];

  await Promise.all(
    productIds.map(async (productId) => {
      const wanted = parsed.data.filter((ref) => ref.productId === productId);
      let catalog;
      try {
        catalog = await getProduct(productId);
      } catch (error) {
        if (error instanceof MarketplaceError && error.status === 404) {
          for (const ref of wanted) result[ref.offerItemId] = NOT_OFFERED;
        } else {
          console.error("[storefront] cart catalog refresh failed", {
            name: error instanceof Error ? error.name : "unknown",
          });
        }
        return;
      }

      // The line may come from any public offer of the product, not only
      // the cheapest one the product page shows.
      for (const ref of wanted) {
        const offer = catalog.offers.find((candidate) =>
          candidate.items.some((item) => item.offerItemId === ref.offerItemId),
        );
        const product = offer
          ? toStorefrontProduct({ ...catalog, offers: [offer] })
          : null;
        const item = product?.catalog?.items.find(
          (candidate) => candidate.offerItemId === ref.offerItemId,
        );
        const label = offer?.items.find(
          (candidate) => candidate.offerItemId === ref.offerItemId,
        )?.label;
        result[ref.offerItemId] =
          product && item
            ? {
                ...cartSnapshot(product, item),
                variantLabel: offer?.hasVariations ? (label ?? null) : null,
                available: item.available,
                offered: true,
              }
            : NOT_OFFERED;
      }
    }),
  );

  return result;
}
