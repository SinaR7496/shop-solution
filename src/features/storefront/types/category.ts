/**
 * Category UI model — what the homepage category components need to render
 * and navigate, and nothing more. Independent of any backend response:
 * data sources map their own shape into this (see src/services/categories.ts).
 */

export interface CategorySummary {
  /**
   * Unique, stable key supplied by the data source (used as the React key).
   * Opaque to the UI: never parsed, displayed or used to build URLs.
   */
  key: string;
  /** Display name */
  name: string;
  /** Where the card leads; built by the data source, never by the UI */
  href: string;
  /** Number of products; omitted when the source does not provide it */
  productCount?: number;
  /** Absolute or root-relative image URL; null shows the placeholder */
  imageUrl: string | null;
}

export type CategoriesResult =
  | { status: "ok"; categories: CategorySummary[] }
  | { status: "error"; message: string };
