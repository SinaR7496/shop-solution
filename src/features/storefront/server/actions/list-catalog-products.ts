import "server-only";
import { z } from "zod";
import { getSeller, listDiscoveryOffers } from "@/features/marketplace/server";
import type { ProductCardData } from "@/features/storefront/components/ProductCard";

export const CATALOG_PAGE_SIZE = 24;

/** One card on `/products`: a public Marketplace offer. */
export type CatalogListing = ProductCardData & {
  offerId: string;
  /** Category slug, for the card label lookup. */
  categorySlug: string;
  /** Items of the offer have different prices; `price` is the cheapest. */
  priceVaries: boolean;
};

export type CatalogPageResult =
  | {
      status: "ok";
      items: CatalogListing[];
      total: number;
      page: number;
      pageCount: number;
      pageSize: number;
    }
  | { status: "error" };

const inputSchema = z.object({
  category: z.string().trim().min(1).max(100).optional(),
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
});

/**
 * Browse Marketplace's public offers (active offer, shop and product, with at
 * least one active item), freshly read on every call, sorted by name.
 * `category` is a Marketplace category slug. A page past the end returns no
 * items with the real `total` and `pageCount`. Seller names come from
 * Marketplace's public `getSeller`; a shop that can't be read shows no name.
 * Any Marketplace failure is `{ status: "error" }`: never sample products.
 */
export async function listCatalogProducts(
  input: unknown = {},
): Promise<CatalogPageResult> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { status: "error" };
  const { category, page } = parsed.data;

  let offers;
  try {
    offers = await listDiscoveryOffers("public");
  } catch (error) {
    console.error("[storefront] listCatalogProducts failed", error);
    return { status: "error" };
  }

  const matching = offers
    .filter((offer) => !category || offer.categorySlug === category)
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, "en", { sensitivity: "base" }) ||
        a.offerId.localeCompare(b.offerId),
    );
  const total = matching.length;
  const pageCount = Math.max(1, Math.ceil(total / CATALOG_PAGE_SIZE));
  const slice = matching.slice(
    (page - 1) * CATALOG_PAGE_SIZE,
    page * CATALOG_PAGE_SIZE,
  );

  const sellerIds = [...new Set(slice.map((offer) => offer.sellerId))];
  const sellerNames = new Map(
    await Promise.all(
      sellerIds.map(async (sellerId) => {
        try {
          return [sellerId, (await getSeller(sellerId)).displayName] as const;
        } catch {
          return [sellerId, undefined] as const;
        }
      }),
    ),
  );

  return {
    status: "ok",
    total,
    page,
    pageCount,
    pageSize: CATALOG_PAGE_SIZE,
    items: slice.map((offer) => ({
      offerId: offer.offerId,
      productId: offer.productId,
      name: offer.name,
      category: offer.categorySlug,
      categorySlug: offer.categorySlug,
      sellerName: sellerNames.get(offer.sellerId),
      price: offer.priceMinor / 100,
      priceVaries: offer.maximumPriceMinor > offer.priceMinor,
      images: offer.images.map((image) => image.imageUrl),
      inStock: offer.availability === "in_stock",
    })),
  };
}
