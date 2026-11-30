/**
 * Circular category selector item (homepage). A display model derived from
 * the category service (see src/services/categoryShortcuts.ts); the UI only
 * renders it.
 */

export type CategoryIconId =
  | "shirt"
  | "headphones"
  | "lamp"
  | "sparkles"
  | "dumbbell"
  | "watch"
  | "shoe"
  | "book"
  | "gamepad"
  | "car"
  | "grid";

export interface CategoryShortcut {
  key: string;
  name: string;
  icon: CategoryIconId;
  /** Catalogue destination from the category service; null = preview, not clickable */
  href: string | null;
}
