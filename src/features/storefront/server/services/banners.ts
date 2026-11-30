/**
 * Banners — single entry point for homepage banner content (hero and the
 * promotional cards under it).
 *
 * Flow: Marketing API (future) → adapter → Banner (src/data/banners) → UI.
 * HeroBanner and PromoCards only receive Banners, so changing the source does
 * not touch them.
 *
 * Now: the approved content is local (mockHeroBanner, mockPromoCards).
 *
 * Marketing integration (once its OpenAPI is available):
 *   1. Add the Marketing banner call to a client in src/services/ (or
 *      src/lib/marketing-api.ts), validating the response.
 *   2. Map the banner Marketing marks for the homepage hero to Banner
 *      (headline, subheadline, imageUrl, targetUrl, targetLabel).
 *   3. Return it from loadHeroBanner() / loadPromoCards(). If the call fails
 *      or nothing is scheduled, return the local defaults below: they are the
 *      shop's standing presentation, not campaigns, so no promotion is invented.
 */

import {
  mockHeroBanner,
  mockPromoCards,
  type Banner,
} from "@/features/storefront/data/banners";
import { fetchActivePromotions } from "@/features/storefront/utils/marketing-api";
import { ROUTES } from "@/features/storefront/utils/routes";

export async function loadHeroBanner(): Promise<Banner> {
  try {
    const promotions = await fetchActivePromotions();
    const active = promotions[0];
    if (active) {
      return {
        bannerId: active.promotionId,
        label: "Active Promotion",
        headline: active.name,
        subheadline: active.description,
        imageUrl: mockHeroBanner.imageUrl,
        imagePosition: mockHeroBanner.imagePosition,
        backgroundColor: mockHeroBanner.backgroundColor,
        targetUrl: ROUTES.catalogue,
        targetLabel: "Explore deals",
      };
    }
  } catch (error) {
    console.warn("[Banners] Could not load live promotion banner:", error);
  }
  return mockHeroBanner;
}

export async function loadPromoCards(): Promise<Banner[]> {
  return mockPromoCards;
}
