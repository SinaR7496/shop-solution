/**
 * Sale navigation entry — a Storefront navigation action, not a Marketplace
 * category. Its destination will come from Marketing (promotions) once that
 * integration exists; see src/services/sale.ts.
 */
export interface SaleNavItem {
  /** Visible label, e.g. "Sale" */
  label: string;
  /** Destination, or null while no sale page exists (shown as "coming soon") */
  href: string | null;
}
