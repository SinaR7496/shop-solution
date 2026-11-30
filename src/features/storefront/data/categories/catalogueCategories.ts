/**
 * Category stand-in — derived from the mock product catalogue.
 *
 * Stands for Marketplace category data until its OpenAPI is available. It
 * lists exactly the categories the catalogue (src/data/products) contains,
 * with their real product counts and links to the existing catalogue filter,
 * so the homepage never shows a category the catalogue cannot display.
 * Replace together with the mock catalogue when Marketplace is connected.
 *
 * The catalogue only knows category names, so the name doubles as the key
 * here. This is a property of the stand-in, not an assumption of the UI:
 * Marketplace categories should provide their own IDs.
 */

import {
  getProductsByCategory,
  productCategories,
} from "@/features/storefront/data/products";
import { categoryUrl } from "@/features/storefront/utils/routes";
import type { CategorySummary } from "@/features/storefront/types/category";

const IMAGE_BASE = "/assets/images/products";

/**
 * Development imagery per category: light studio shots from the local product
 * photos, chosen to look consistent and not to repeat the photos already used
 * by the homepage banners and Popular Products. Categories not listed get the
 * placeholder.
 */
const CATEGORY_IMAGES: Record<string, string> = {
  Electronics: `${IMAGE_BASE}/instant-camera.jpg`,
  Fashion: `${IMAGE_BASE}/suede-shoes.jpg`,
  "Home & Living": `${IMAGE_BASE}/succulent-pot.jpg`,
  "Sports & Outdoor": `${IMAGE_BASE}/water-bottle.jpg`,
};

/** Preferred display order; unknown categories follow alphabetically. */
const DISPLAY_ORDER = [
  "Electronics",
  "Fashion",
  "Home & Living",
  "Sports & Outdoor",
];

function displayRank(name: string): number {
  const index = DISPLAY_ORDER.indexOf(name);
  return index === -1 ? DISPLAY_ORDER.length : index;
}

export function getCatalogueCategories(): CategorySummary[] {
  return [...productCategories]
    .sort((a, b) => displayRank(a) - displayRank(b) || a.localeCompare(b))
    .map((name) => ({
      key: `catalogue:${name}`,
      name,
      href: categoryUrl(name),
      productCount: getProductsByCategory(name).length,
      imageUrl: CATEGORY_IMAGES[name] ?? null,
    }));
}

// ---------------------------------------------------------------------------
// Preview scenarios (same `?simulate=` convention as src/lib/mock-api.ts)
// ---------------------------------------------------------------------------
export type CategoriesPreviewScenario = "loading" | "empty" | "error";

const SCENARIOS: Record<string, CategoriesPreviewScenario> = {
  "categories-loading": "loading",
  "categories-empty": "empty",
  "categories-error": "error",
};

/** Scenario requested with `?simulate=categories-…` in the current URL, or null. */
export function categoriesPreviewScenario(): CategoriesPreviewScenario | null {
  if (typeof window === "undefined") return null;
  return (
    SCENARIOS[
      new URLSearchParams(window.location.search).get("simulate") ?? ""
    ] ?? null
  );
}

/**
 * Simulated category call for state previews (0.6 s delay).
 * `loading` never resolves; `error` fails the first attempt only, so
 * "Try again" can be seen working; `empty` returns no categories.
 */
export async function fetchSimulatedCategories(
  scenario: CategoriesPreviewScenario,
  attempt: number,
): Promise<CategorySummary[]> {
  if (scenario === "loading") return new Promise<never>(() => {});
  await new Promise((resolve) => setTimeout(resolve, 600));
  if (scenario === "error" && attempt === 0)
    throw new Error("Categories unavailable");
  if (scenario === "empty") return [];
  return getCatalogueCategories();
}
