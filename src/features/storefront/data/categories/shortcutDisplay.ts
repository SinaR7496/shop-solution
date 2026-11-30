/**
 * Display data for the circular category selector: icon per category name and
 * the approved display order (Storefront_HP_Design1). Presentation only; no
 * category IDs or URLs live here. Categories not listed get the generic icon
 * and follow in the order the category service returns them.
 */

import type { CategoryIconId } from "@/features/storefront/types/categoryShortcut";

export const SHORTCUT_ORDER = [
  "Fashion",
  "Electronics",
  "Home & Living",
  "Beauty",
  "Sports & Outdoor",
  "Accessories",
  "Footwear",
  "Books",
  "Toys & Games",
  "Automotive",
];

export const SHORTCUT_ICONS: Record<string, CategoryIconId> = {
  Fashion: "shirt",
  Electronics: "headphones",
  "Home & Living": "lamp",
  Beauty: "sparkles",
  "Sports & Outdoor": "dumbbell",
  Accessories: "watch",
  Footwear: "shoe",
  Books: "book",
  "Toys & Games": "gamepad",
  Automotive: "car",
};
