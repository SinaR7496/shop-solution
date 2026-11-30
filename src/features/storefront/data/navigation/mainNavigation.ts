/**
 * Main header navigation entries, in display order (approved design).
 *
 * Category entries name a catalogue category; the service turns them into the
 * existing catalogue filter URL. Beauty and Brands have no catalogue data or
 * page yet (Marketplace), so they have no destination and render as
 * placeholders. Sale comes from loadSaleNavigation() (Marketing).
 */

export type MainNavEntry =
  | { key: string; label: string; kind: "catalogue" }
  | { key: string; label: string; kind: "category"; category: string }
  | { key: string; label: string; kind: "unavailable" }
  | { key: string; kind: "sale" };

export const mainNavigation: MainNavEntry[] = [
  { key: "shop", label: "Shop", kind: "catalogue" },
  { key: "fashion", label: "Fashion", kind: "category", category: "Fashion" },
  {
    key: "electronics",
    label: "Electronics",
    kind: "category",
    category: "Electronics",
  },
  {
    key: "home-living",
    label: "Home & Living",
    kind: "category",
    category: "Home & Living",
  },
  { key: "beauty", label: "Beauty", kind: "unavailable" },
  { key: "brands", label: "Brands", kind: "unavailable" },
  { key: "sale", kind: "sale" },
];
