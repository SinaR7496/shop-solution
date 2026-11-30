/**
 * Mock banners — stand-in for Marketing `banners[]`
 * (`bannerId`, `imageUrl`, `targetUrl`) until the backend is connected.
 */

import { categoryUrl, ROUTES } from "@/features/storefront/utils/routes";

export interface Banner {
  bannerId: string;
  headline: string;
  subheadline: string;
  imageUrl: string;
  targetUrl: string;
  /** Text of the call-to-action link */
  targetLabel: string;
  /** Short campaign label shown above the headline, e.g. "New arrivals" */
  label?: string;
  /** Desktop focal point for the artwork (CSS position), e.g. "45% center" */
  imagePosition?: string;
  /** Phones: focal point when only a narrow part of the artwork shows beside the text */
  imagePositionCompact?: string;
  /** Background shown behind/around the artwork (matches its plain edge) */
  backgroundColor?: string;
}

const IMAGE_BASE = "/assets/images/products";

const BANNER_BASE = "/assets/images/banners";

/**
 * Homepage hero (approved design). Local content until Marketing provides
 * banners; read it through loadHeroBanner() in src/services/banners.ts.
 * The image is artwork only: label, headline, subtitle and button are
 * rendered as real text by HeroBanner.
 */
export const mockHeroBanner: Banner = {
  bannerId: "B-1",
  label: "New arrivals",
  headline: "Discover your next favorite.",
  subheadline:
    "Shop the latest in fashion, electronics, home and more — all in one place, at great prices.",
  imageUrl: `${BANNER_BASE}/calm_blue_hero_v2.jpg`,
  imagePosition: "85% 12%",
  backgroundColor: "#a9c0d6",
  targetUrl: ROUTES.catalogue,
  targetLabel: "Shop now",
};

/**
 * Promotional cards directly under the hero (approved design). Local content
 * until Marketing provides them; read through loadPromoCards(). Links use the
 * existing catalogue category filter.
 */
export const mockPromoCards: Banner[] = [
  {
    bannerId: "B-5",
    headline: "Fashion",
    subheadline: "Style for Every Occasion",
    imageUrl: `${BANNER_BASE}/calm_blue_fashion_v2.jpg`,
    imagePosition: "right center",
    backgroundColor: "#accbe6",
    targetUrl: categoryUrl("Fashion"),
    targetLabel: "Shop now",
  },
  {
    bannerId: "B-6",
    headline: "Electronics",
    subheadline: "Tech for a Smarter Life",
    imageUrl: `${BANNER_BASE}/calm_blue_electronics_v2.jpg`,
    imagePosition: "right center",
    backgroundColor: "#d1ebfd",
    targetUrl: categoryUrl("Electronics"),
    targetLabel: "Shop now",
  },
  {
    bannerId: "B-7",
    headline: "Home & Living",
    subheadline: "Create a Space You Love",
    imageUrl: `${BANNER_BASE}/calm_blue_home_living_v2.jpg`,
    imagePosition: "right center",
    backgroundColor: "#c0d3e4",
    targetUrl: categoryUrl("Home & Living"),
    targetLabel: "Shop now",
  },
];

/** Campaign posterboard. */
export const mockCampaignBanners: Banner[] = [
  {
    bannerId: "B-2",
    headline: "Refresh your home",
    subheadline: "Lamps, chairs and plants for a cosier place.",
    imageUrl: `${IMAGE_BASE}/desk-lamp.jpg`,
    targetUrl: categoryUrl("Home & Living"),
    targetLabel: "Shop Home & Living",
  },
  {
    bannerId: "B-3",
    headline: "Ready for the outdoors",
    subheadline: "Backpacks, bottles and gear for your next trip.",
    imageUrl: `${IMAGE_BASE}/travel-backpack.jpg`,
    targetUrl: categoryUrl("Sports & Outdoor"),
    targetLabel: "Shop Sports & Outdoor",
  },
  {
    bannerId: "B-4",
    headline: "Sound and tech",
    subheadline: "Headphones and wearables at reduced prices.",
    imageUrl: `${IMAGE_BASE}/wireless-headphones.jpg`,
    targetUrl: categoryUrl("Electronics"),
    targetLabel: "Shop Electronics",
  },
];
