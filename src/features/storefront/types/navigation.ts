/**
 * Main header navigation UI model. Independent of any backend response:
 * data sources map their own shape into this (see src/services/navigation.ts).
 */
export interface MainNavItem {
  key: string;
  label: string;
  /** Destination; null = not available yet (shown as a non-interactive placeholder) */
  href: string | null;
  /** Visual emphasis: 'sale' renders orange-red */
  tone?: "sale";
}
