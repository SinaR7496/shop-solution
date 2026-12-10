/**
 * Homepage — ui-spec §3.2 / Journey 1 (First-time & returning customer)
 *
 * Three sections:
 *   1. Hero banner, three promotional cards and the circular category selector
 *      (src/services/banners → HeroBanner, PromoCards; src/services/categories
 *      → CircularCategoryNav)
 *   2. Campaign posterboard
 *   3. Popular products
 *
 * Data sources (mock until the backend is connected):
 *   - Banners:  src/data/banners  (Marketing → banners[])
 *   - Products: Marketplace's public catalog (`searchCatalog`), so every
 *     product shown can be ordered
 *   - Categories: src/services/categories (Marketplace stand-in: catalogue categories)
 */

import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import ProductCard from "@/features/storefront/components/ProductCard";
import HeroBanner from "@/features/storefront/components/HeroBanner";
import PromoCards from "@/features/storefront/components/PromoCards";
import CircularCategoryNav from "@/features/storefront/components/CircularCategoryNav";
import { mockCampaignBanners } from "@/features/storefront/data/banners";
import { ROUTES } from "@/features/storefront/utils/routes";
import { loadCategories } from "@/features/storefront/server/services/categories";
import {
  loadHeroBanner,
  loadPromoCards,
} from "@/features/storefront/server/services/banners";
import { loadShortcutPreviews } from "@/features/storefront/server/services/categoryShortcuts";
import { searchCatalog } from "@/features/storefront/server/services/catalog-search";

export const metadata: Metadata = {
  title: "ERP Storefront",
  description: "Browse products from the ERP Storefront.",
};

/** Marketplace listings change; rebuild the cached page at most every minute. */
export const revalidate = 60;

/** How many Marketplace listings the homepage highlights */
const POPULAR_PRODUCT_COUNT = 4;

export default async function HomePage() {
  const [categories, heroBanner, promoCards, shortcutPreviews, catalog] =
    await Promise.all([
      loadCategories(),
      loadHeroBanner(),
      loadPromoCards(),
      loadShortcutPreviews(),
      searchCatalog(""),
    ]);
  const popularProducts =
    catalog.status === "ok"
      ? catalog.items.slice(0, POPULAR_PRODUCT_COUNT)
      : [];

  return (
    <>
      <div className="home-calm max-w-screen-xl mx-auto px-4 py-8 flex flex-col gap-8">
        {/* ── Section 1: Hero banner + promotional cards (one wide showcase) ── */}
        <div className="home-showcase">
          <HeroBanner banner={heroBanner} />
          <PromoCards cards={promoCards} />
          {/* Circular category selector, same width as the cards above */}
          <CircularCategoryNav
            initial={categories}
            previewNames={shortcutPreviews}
          />
        </div>

        {/* ── Section 2: Campaign posterboard ── */}
        <section aria-labelledby="campaigns-heading">
          <h2
            id="campaigns-heading"
            className="text-xl font-semibold mb-4"
            style={{ color: "var(--color-text-main)" }}
          >
            Featured Campaigns
          </h2>

          <ul className="product-grid">
            {mockCampaignBanners.map((banner) => (
              <li key={banner.bannerId}>
                <Link
                  href={banner.targetUrl}
                  className="card product-card flex flex-col overflow-hidden h-full"
                  style={{ color: "var(--color-text-main)" }}
                >
                  <div
                    className="relative w-full aspect-video"
                    style={{ background: "var(--color-neutral-100)" }}
                  >
                    <Image
                      src={banner.imageUrl}
                      alt=""
                      fill
                      sizes="(min-width: 768px) 33vw, 100vw"
                      className="object-cover"
                    />
                  </div>
                  <div className="p-4 flex flex-col gap-1">
                    <h3 className="text-base font-bold">{banner.headline}</h3>
                    <p
                      className="text-sm"
                      style={{ color: "var(--color-text-muted)" }}
                    >
                      {banner.subheadline}
                    </p>
                    <span
                      className="text-sm font-semibold mt-2"
                      style={{ color: "var(--color-accent)" }}
                    >
                      {banner.targetLabel} →
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* ── Section 4: Popular products ── */}
        <section aria-labelledby="popular-heading">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h2
              id="popular-heading"
              className="text-xl font-semibold"
              style={{ color: "var(--color-text-main)" }}
            >
              Popular Products
            </h2>
            <Link href={ROUTES.catalogue} className="text-sm font-semibold">
              View all products →
            </Link>
          </div>

          {popularProducts.length > 0 ? (
            <ul className="product-grid">
              {popularProducts.map((product) => (
                <li key={product.offerId}>
                  <ProductCard product={product} />
                </li>
              ))}
            </ul>
          ) : (
            <p
              className="card p-6 text-sm"
              style={{ color: "var(--color-text-muted)" }}
            >
              No products available at the moment.
            </p>
          )}
        </section>
      </div>
    </>
  );
}
