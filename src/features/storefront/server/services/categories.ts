/**
 * Categories — single entry point for category data (circular category
 * selector, header navigation).
 *
 * Flow: data source → adapter → CategorySummary (src/types/category.ts) → UI.
 * The UI only ever sees CategorySummary, so swapping the source does not
 * touch any component.
 *
 * Current source: 'catalogue' — categories of the mock product catalogue
 * (src/data/categories), the same stand-in the catalogue page uses, so the selector's
 * categories, counts and the catalogue filter always agree.
 *
 * Marketplace integration (once its OpenAPI is available):
 *   1. Add the Marketplace API client in src/services/ (like
 *      search-recommendations-api.ts), validating its response.
 *   2. Map each Marketplace category to CategorySummary in that client:
 *      key = Marketplace category ID, href = the catalogue URL for that ID.
 *   3. Return it from loadCategories() below, without a mock fallback:
 *      failures must surface as `status: 'error'`, never as sample data.
 */

import {
  categoriesPreviewScenario,
  fetchSimulatedCategories,
  getCatalogueCategories,
} from "@/features/storefront/data/categories";
import type { CategoriesResult } from "@/features/storefront/types/category";

/** Never throws; failures come back as `status: 'error'`. */
export async function loadCategories(attempt = 0): Promise<CategoriesResult> {
  try {
    const scenario = categoriesPreviewScenario();
    const categories = scenario
      ? await fetchSimulatedCategories(scenario, attempt)
      : getCatalogueCategories();
    return { status: "ok", categories };
  } catch (err) {
    return {
      status: "error",
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

/** True when the URL asks for a state preview, so the section reloads in the browser. */
export function categoriesPreviewRequested(): boolean {
  return categoriesPreviewScenario() !== null;
}
