/**
 * Circular category selector — adapter from the category service to the
 * selector's display model.
 *
 * Flow: Marketplace API (future) → loadCategories() (src/services/categories.ts)
 * → CategorySummary → toCategoryShortcuts() → CircularCategoryNav.
 *
 * - Real categories keep the href the category service supplies (today the
 *   existing catalogue filter); nothing is built here.
 * - Development-only preview names fill the approved ten-item row; they have
 *   no href and are never returned in production builds.
 * - When Marketplace provides categories, they flow through unchanged; only
 *   icons for new names may need adding in src/data/categories/shortcutDisplay.ts.
 */

import {
  SHORTCUT_ICONS,
  SHORTCUT_ORDER,
} from "@/features/storefront/data/categories/shortcutDisplay";
import type { CategorySummary } from "@/features/storefront/types/category";
import type { CategoryShortcut } from "@/features/storefront/types/categoryShortcut";

export async function loadShortcutPreviews(): Promise<string[]> {
  if (process.env.NODE_ENV === "production") return [];
  const { shortcutPreviewNames } =
    await import("@/features/storefront/data/categories/shortcutPreview");
  return shortcutPreviewNames;
}

export function toCategoryShortcuts(
  categories: CategorySummary[],
  previewNames: string[],
): CategoryShortcut[] {
  const real: CategoryShortcut[] = categories.map((c) => ({
    key: c.key,
    name: c.name,
    icon: SHORTCUT_ICONS[c.name] ?? "grid",
    href: c.href,
  }));
  const realNames = new Set(real.map((s) => s.name));
  const previews: CategoryShortcut[] = previewNames
    .filter((name) => !realNames.has(name))
    .map((name) => ({
      key: `preview:${name}`,
      name,
      icon: SHORTCUT_ICONS[name] ?? "grid",
      href: null,
    }));

  const rank = (name: string) => {
    const i = SHORTCUT_ORDER.indexOf(name);
    return i === -1 ? SHORTCUT_ORDER.length : i;
  };
  // Stable sort: known names in the approved order, others keep service order after them
  return [...real, ...previews].sort((a, b) => rank(a.name) - rank(b.name));
}
