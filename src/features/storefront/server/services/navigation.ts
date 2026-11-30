/**
 * Main header navigation: single entry point for its items.
 *
 * Resolves the entries in src/data/navigation to MainNavItem:
 *   - Shop → product catalogue
 *   - categories → existing catalogue filter (categoryUrl), only when the
 *     category exists in the current category source (loadCategories());
 *     otherwise the entry stays a placeholder
 *   - Beauty / Brands → placeholders until Marketplace provides them
 *   - Sale → loadSaleNavigation() (Marketing); placeholder until it has a page
 *
 * Marketplace integration: when categories carry Marketplace IDs, use the
 * matching CategorySummary.href here instead of categoryUrl(name).
 */

import { mainNavigation } from "@/features/storefront/data/navigation/mainNavigation";
import { ROUTES } from "@/features/storefront/utils/routes";
import { loadCategories } from "@/features/storefront/server/services/categories";
import { loadSaleNavigation } from "@/features/storefront/server/services/sale";
import type { MainNavItem } from "@/features/storefront/types/navigation";

export async function loadMainNavigation(): Promise<MainNavItem[]> {
  const [categories, sale] = await Promise.all([
    loadCategories(),
    loadSaleNavigation(),
  ]);
  const categoryHref = new Map(
    categories.status === "ok"
      ? categories.categories.map((c) => [c.name, c.href] as const)
      : [],
  );

  return mainNavigation.map((entry): MainNavItem => {
    switch (entry.kind) {
      case "catalogue":
        return { key: entry.key, label: entry.label, href: ROUTES.catalogue };
      case "category":
        return {
          key: entry.key,
          label: entry.label,
          href: categoryHref.get(entry.category) ?? null,
        };
      case "unavailable":
        return { key: entry.key, label: entry.label, href: null };
      case "sale":
        return {
          key: entry.key,
          label: sale.label,
          href: sale.href,
          tone: "sale",
        };
    }
  });
}
